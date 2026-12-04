#include <FUT020PacketFormatter.h>
#include <FUT021PacketFormatter.h>
#include <Units.h>

void FUT020PacketFormatter::updateColorRaw(uint8_t color) {
  command(static_cast<uint8_t>(FUT020Command::COLOR), color);
}

void FUT020PacketFormatter::updateHue(uint16_t hue) {
  uint16_t remapped = Units::rescale<uint16_t, uint16_t>(hue, 255.0, 360.0);
  remapped = (remapped + 0xB0) % 0x100;
  updateColorRaw(remapped);
}

void FUT020PacketFormatter::updateColorWhite() {
  command(static_cast<uint8_t>(FUT020Command::COLOR_WHITE_TOGGLE), 0);
}

void FUT020PacketFormatter::nextMode() {
  command(static_cast<uint8_t>(FUT020Command::MODE_SWITCH), 0);
}

void FUT020PacketFormatter::updateBrightness(uint8_t value) {
  const GroupState* state = this->stateStore->get(deviceId, groupId, MiLightRemoteType::REMOTE_TYPE_FUT020);
  int8_t knownValue = (state != NULL && state->isSetBrightness())
    ? state->getBrightness() / FUT02xPacketFormatter::NUM_BRIGHTNESS_INTERVALS
    : -1;

  valueByStepFunction(
    &PacketFormatter::increaseBrightness,
    &PacketFormatter::decreaseBrightness,
    FUT02xPacketFormatter::NUM_BRIGHTNESS_INTERVALS,
    value / FUT02xPacketFormatter::NUM_BRIGHTNESS_INTERVALS,
    knownValue
  );
}

void FUT020PacketFormatter::increaseBrightness() {
  command(static_cast<uint8_t>(FUT020Command::BRIGHTNESS_UP), 0);
}

void FUT020PacketFormatter::decreaseBrightness() {
  command(static_cast<uint8_t>(FUT020Command::BRIGHTNESS_DOWN), 0);
}

void FUT020PacketFormatter::updateStatus(MiLightStatus status, uint8_t groupId) {
  command(static_cast<uint8_t>(FUT020Command::ON_OFF), 0);
}

BulbId FUT020PacketFormatter::parsePacket(const uint8_t* packet, JsonObject result) {
  uint16_t devId = ((uint16_t)packet[1] << 8) | packet[2];
  uint8_t fullCmd = packet[FUT02xPacketFormatter::FUT02X_COMMAND_INDEX];
  uint8_t arg = packet[FUT02xPacketFormatter::FUT02X_ARGUMENT_INDEX];

  // Pure self-contained signature tracker distinguishing FUT021 (Split-Arc CCT) from FUT020 (RGB Wheel):
  // - FUT020 RGB uses cmd 0x04 as primary power toggle AND sets bit 0x10 (0x11/0x13) on brightness holds.
  // - FUT021 Split-Arc CCT uses cmd 0x02 (ON) & cmd 0x05 (OFF), never sets 0x10 on 0x01/0x03, and Center Sun sends [EE 00] + [00 04].
  struct A5Sig { uint16_t id; bool sawRgbHold; bool sawCctSignature; uint8_t lastArcArg; uint32_t lastArcMs; bool toggleOn; };
  static A5Sig s_a5[8] = {};
  int slot = -1, empty = -1;
  for (int i = 0; i < 8; i++) {
    if (s_a5[i].id == devId) { slot = i; break; }
    if (empty < 0 && s_a5[i].id == 0) empty = i;
  }
  if (slot < 0) {
    slot = (empty >= 0) ? empty : 0;
    s_a5[slot] = { devId, false, false, 0, 0, false };
  }

  uint32_t nowMs = millis();
  if ((fullCmd & 0x10) != 0 && ((fullCmd & 0x0F) == 0x01 || (fullCmd & 0x0F) == 0x03)) {
    s_a5[slot].sawRgbHold = true;
  }
  if (fullCmd == 0x00) {
    s_a5[slot].lastArcArg = arg;
    s_a5[slot].lastArcMs = nowMs;
  }
  if (fullCmd == 0x04 && s_a5[slot].lastArcArg == 0xEE && (nowMs - s_a5[slot].lastArcMs) < 350) {
    s_a5[slot].sawCctSignature = true;
  }

  bool isCct021 = !s_a5[slot].sawRgbHold &&
                  (s_a5[slot].sawCctSignature || ((fullCmd == 0x02 || fullCmd == 0x05) && !s_a5[slot].toggleOn));

  if (isCct021) {
    s_a5[slot].sawCctSignature = true;
    static FUT021PacketFormatter s_fut021;
    return s_fut021.parsePacket(packet, result);
  }

  FUT020Command command = static_cast<FUT020Command>(fullCmd & 0x0F);
  BulbId bulbId(devId, 0, REMOTE_TYPE_FUT020);

  switch (command) {
    case FUT020Command::ON_OFF:
      s_a5[slot].toggleOn = !s_a5[slot].toggleOn;
      result[GroupStateFieldNames::STATE] = s_a5[slot].toggleOn ? "ON" : "OFF";
      break;
    case FUT020Command::BRIGHTNESS_DOWN:
      result[GroupStateFieldNames::COMMAND] = "brightness_down";
      break;
    case FUT020Command::BRIGHTNESS_UP:
      result[GroupStateFieldNames::COMMAND] = "brightness_up";
      break;
    case FUT020Command::MODE_SWITCH:
      result[GroupStateFieldNames::COMMAND] = "next_mode";
      break;
    case FUT020Command::COLOR_WHITE_TOGGLE:
      result[GroupStateFieldNames::COMMAND] = "color_white_toggle";
      break;
    case FUT020Command::COLOR: {
      uint16_t remappedColor = Units::rescale<uint16_t, uint16_t>(arg, 360.0, 255.0);
      remappedColor = (360 - ((remappedColor + 356) % 360)) % 360;
      result[GroupStateFieldNames::HUE] = remappedColor;
      break;
    }
  }

  return bulbId;
}
