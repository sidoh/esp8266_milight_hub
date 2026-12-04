#include <FUT090PacketFormatter.h>
#include <V2RFEncoding.h>
#include <Units.h>
#include <MiLightCommands.h>

static const uint8_t FUT090_OFFSETS[9][4] = {
  { 0x45, 0x1F, 0x14, 0x5C }, // 1: proto
  { 0x2B, 0xC9, 0xE3, 0x11 }, // 2: id hi
  { 0x6D, 0x5F, 0x8A, 0x2B }, // 3: id lo
  { 0xAF, 0x03, 0x1D, 0xF3 }, // 4: cmd
  { 0x1A, 0xE2, 0xF0, 0xD1 }, // 5: arg
  { 0x04, 0xD8, 0x71, 0x42 }, // 6: seq
  { 0xAF, 0x04, 0xDD, 0x07 }, // 7: flags (0x80 / 0x00)
  { 0x61, 0x13, 0x38, 0x64 }, // 8: flags2 (0x80 / 0x00)
  { 0xE2, 0xF1, 0x85, 0x28 }  // 9: channel (0..99)
};

void FUT090PacketFormatter::decodeFut090(const uint8_t* raw, uint8_t* dec) {
  const uint8_t k = raw[0];
  const uint8_t xk = V2RFEncoding::xorKey(k);
  const uint8_t jump = (k >= 0x54 && k < 0xD4) ? 0x80 : 0x00;
  dec[0] = k;
  for (size_t i = 1; i <= 9; i++) {
    uint8_t off = (uint8_t)(FUT090_OFFSETS[i - 1][k & 3] + jump);
    dec[i] = V2RFEncoding::decodeByte(raw[i], 0, xk, off);
  }
  dec[10] = raw[10];
}

void FUT090PacketFormatter::encodeFut090(uint8_t* pkt) {
  const uint8_t k = pkt[0];
  const uint8_t xk = V2RFEncoding::xorKey(k);
  const uint8_t jump = (k >= 0x54 && k < 0xD4) ? 0x80 : 0x00;
  uint8_t sum = xk;
  for (size_t i = 1; i <= 9; i++) {
    sum = (uint8_t)(sum + pkt[i]);
    uint8_t off = (uint8_t)(FUT090_OFFSETS[i - 1][k & 3] + jump);
    pkt[i] = V2RFEncoding::encodeByte(pkt[i], 0, xk, off);
  }
  pkt[10] = (uint8_t)(sum + k);
}

bool FUT090PacketFormatter::canHandle(const uint8_t* packet, const size_t len) {
  return len == FUT090_PACKET_LEN;
}

void FUT090PacketFormatter::initializePacket(uint8_t* packet) {
  packet[0] = sequenceNum;
  packet[1] = 0x22;
  packet[2] = (uint8_t)(deviceId >> 8);
  packet[3] = (uint8_t)(deviceId & 0xFF);
  packet[4] = 0x01;
  packet[5] = 0x00;
  packet[6] = sequenceNum++;
  packet[7] = 0x80;
  packet[8] = 0x80;
  packet[9] = (groupId <= 99) ? groupId : 0;
  packet[10] = 0x00;
}

void FUT090PacketFormatter::finalizePacket(uint8_t* packet) {
  encodeFut090(packet);
}

void FUT090PacketFormatter::command(uint8_t cmd, uint8_t arg) {
  pushPacket();
  currentPacket[4] = cmd;
  currentPacket[5] = arg;
}

void FUT090PacketFormatter::updateStatus(MiLightStatus status, uint8_t grp) {
  this->groupId = grp;
  command(0x01, status == ON ? 0x00 : 0x01);
}

void FUT090PacketFormatter::updateBrightness(uint8_t value) {
  uint8_t b = Units::rescale<uint8_t, uint8_t>(constrain(value, (uint8_t)0, (uint8_t)100), 99, 100);
  if (b < 1 && value > 0) b = 1;
  command(0x04, b);
}

void FUT090PacketFormatter::updateSaturation(uint8_t value) {
  uint8_t inv = 100 - constrain(value, (uint8_t)0, (uint8_t)100);
  uint8_t rawSat = (uint8_t)(100 + Units::rescale<uint8_t, uint8_t>(inv, 29, 100));
  command(0x04, rawSat);
}

void FUT090PacketFormatter::updateHue(uint16_t value) {
  updateColorRaw(Units::rescale(value, 255, 360));
}

void FUT090PacketFormatter::updateColorRaw(uint8_t value) {
  command(0x02, value);
}

void FUT090PacketFormatter::updateColorWhite() {
  command(0x03, 19);
}

void FUT090PacketFormatter::updateTemperature(uint8_t value) {
  uint8_t step = Units::rescale<uint8_t, uint8_t>(constrain(value, (uint8_t)0, (uint8_t)100), 38, 100);
  command(0x03, step);
}

void FUT090PacketFormatter::updateMode(uint8_t value) {
  command(0x07, constrain(value, (uint8_t)1, (uint8_t)9));
}

void FUT090PacketFormatter::modeSpeedUp() {
  command(0x05, 0x02);
}

void FUT090PacketFormatter::modeSpeedDown() {
  command(0x05, 0x01);
}

void FUT090PacketFormatter::pair() {
  pushPacket();
  currentPacket[4] = 0x08;
  currentPacket[5] = groupId;
  currentPacket[7] = 0x00;
  currentPacket[9] = 0x00;
}

void FUT090PacketFormatter::unpair() {
  pushPacket();
  currentPacket[4] = 0x09;
  currentPacket[5] = groupId;
  currentPacket[7] = 0x00;
  currentPacket[9] = 0x00;
}

BulbId FUT090PacketFormatter::parsePacket(const uint8_t* packet, JsonObject result) {
  uint8_t dec[FUT090_PACKET_LEN];
  decodeFut090(packet, dec);

  uint16_t devId = ((uint16_t)dec[2] << 8) | dec[3];
  uint8_t rawCmd = dec[4];
  bool isHeld = (rawCmd & 0x80) != 0;
  uint8_t cmd = rawCmd & 0x7F;
  uint8_t arg = dec[5];
  uint8_t ch  = (dec[9] <= 99) ? dec[9] : 0;

  if ((cmd == 0x08 || cmd == 0x09) && ch == 0 && arg <= 99) {
    ch = arg;
  }

  BulbId bulbId(devId, ch, REMOTE_TYPE_FUT090);

  switch (cmd) {
    case 0x00:
      // CH 00 / Select / All-channel sync: check if arg encodes ON (0x00/0x63) vs OFF (0x01)
      if (arg == 0x01) {
        result[GroupStateFieldNames::STATE] = "OFF";
      } else {
        result[GroupStateFieldNames::STATE] = "ON";
      }
      break;
    case 0x01:
      if (isHeld && arg == 0x01) {
        result[GroupStateFieldNames::COMMAND] = MiLightCommandNames::NIGHT_MODE;
      } else if (arg == 0x00) {
        result[GroupStateFieldNames::STATE] = "ON";
      } else if (arg == 0x01 || arg == 0x02) {
        result[GroupStateFieldNames::STATE] = "OFF";
      } else {
        result[GroupStateFieldNames::COMMAND] = MiLightCommandNames::NIGHT_MODE;
      }
      break;
    case 0x02:
      result[GroupStateFieldNames::HUE] = Units::rescale<uint16_t, uint16_t>(arg, 360, 255.0);
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case 0x03: {
      uint8_t kStep = (arg > 38) ? 38 : arg;
      uint8_t coolPct = Units::rescale<uint8_t, uint8_t>(kStep, 100, 38);
      result[GroupStateFieldNames::COLOR_TEMP] = Units::whiteValToMireds(100 - coolPct, 100);
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    }
    case 0x04:
      if (arg <= 99) {
        result[GroupStateFieldNames::BRIGHTNESS] = Units::rescale<uint8_t, uint8_t>(arg, 255, 99);
        result[GroupStateFieldNames::STATE] = "ON";
      } else if (arg >= 100 && arg <= 129) {
        uint8_t satPct = 100 - Units::rescale<uint8_t, uint8_t>(arg - 100, 100, 29);
        result[GroupStateFieldNames::SATURATION] = satPct;
        result[GroupStateFieldNames::STATE] = "ON";
      }
      break;
    case 0x05:
      if (arg >= 0x02) {
        result[GroupStateFieldNames::COMMAND] = MiLightCommandNames::MODE_SPEED_UP;
      } else {
        result[GroupStateFieldNames::COMMAND] = MiLightCommandNames::MODE_SPEED_DOWN;
      }
      break;
    case 0x07:
      if (arg == 0) {
        result[GroupStateFieldNames::COMMAND] = MiLightCommandNames::SET_WHITE;
      } else {
        result[GroupStateFieldNames::MODE] = constrain(arg, (uint8_t)1, (uint8_t)9);
        result[GroupStateFieldNames::STATE] = "ON";
      }
      break;
    case 0x08:
      result[GroupStateFieldNames::COMMAND] = "pair";
      break;
    case 0x09:
      result[GroupStateFieldNames::COMMAND] = "unpair";
      break;
    default:
      result["button_id"] = rawCmd;
      result["argument"] = arg;
      break;
  }

  return bulbId;
}

void FUT090PacketFormatter::format(uint8_t const* packet, char* buffer) {
  uint8_t dec[FUT090_PACKET_LEN];
  decodeFut090(packet, dec);
  buffer += sprintf_P(buffer, PSTR("Key           : %02X\n"), dec[0]);
  buffer += sprintf_P(buffer, PSTR("Device ID     : %02X%02X\n"), dec[2], dec[3]);
  buffer += sprintf_P(buffer, PSTR("Channel       : %u\n"), dec[9]);
  buffer += sprintf_P(buffer, PSTR("Command       : %02X\n"), dec[4]);
  buffer += sprintf_P(buffer, PSTR("Argument      : %02X\n"), dec[5]);
  buffer += sprintf_P(buffer, PSTR("Sequence      : %02X\n"), dec[6]);
}
