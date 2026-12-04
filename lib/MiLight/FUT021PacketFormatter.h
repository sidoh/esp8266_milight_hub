#pragma once
#include <FUT02xPacketFormatter.h>
#include <Units.h>

enum class FUT021Command {
  ARC_SLIDER      = 0x00,
  BRIGHTNESS_DOWN = 0x01,
  ON              = 0x02,
  BRIGHTNESS_UP   = 0x03,
  CENTER_SUN      = 0x04,
  OFF             = 0x05
};

class FUT021PacketFormatter : public FUT02xPacketFormatter {
public:
  FUT021PacketFormatter()
    : FUT02xPacketFormatter(REMOTE_TYPE_FUT021)
  { }

  virtual void updateStatus(MiLightStatus status, uint8_t groupId) override {
    command(static_cast<uint8_t>(status == ON ? FUT021Command::ON : FUT021Command::OFF), 0);
  }

  virtual void increaseBrightness() override {
    command(static_cast<uint8_t>(FUT021Command::BRIGHTNESS_UP), 0);
  }

  virtual void decreaseBrightness() override {
    command(static_cast<uint8_t>(FUT021Command::BRIGHTNESS_DOWN), 0);
  }

  virtual void updateBrightness(uint8_t value) override {
    // Left half-slider: 0..100 brightness -> 250 (0xFA min) down to 150 (0x96 max)
    uint8_t clamped = constrain(value, 0, 100);
    uint8_t rawArc = (uint8_t)(250 - clamped);
    command(static_cast<uint8_t>(FUT021Command::ARC_SLIDER), rawArc);
  }

  virtual void updateTemperature(uint8_t value) override {
    // Right half-slider: value 0..100 (0=Warm 370 mireds -> 21 [0x15], 100=Cool 153 mireds -> 121 [0x79])
    uint8_t clamped = constrain(value, 0, 100);
    uint8_t rawArc = (uint8_t)(21 + clamped);
    command(static_cast<uint8_t>(FUT021Command::ARC_SLIDER), rawArc);
  }

  virtual void updateColorWhite() override {
    command(static_cast<uint8_t>(FUT021Command::CENTER_SUN), 0);
  }

  virtual BulbId parsePacket(const uint8_t* packet, JsonObject result) override {
    uint8_t rawCmd = packet[FUT02xPacketFormatter::FUT02X_COMMAND_INDEX] & 0x0F;
    uint8_t arg    = packet[FUT02xPacketFormatter::FUT02X_ARGUMENT_INDEX];
    uint16_t devId = ((uint16_t)packet[1] << 8) | packet[2];
    BulbId bulbId(devId, 0, REMOTE_TYPE_FUT021);

    switch (static_cast<FUT021Command>(rawCmd)) {
      case FUT021Command::ON:
        result[GroupStateFieldNames::STATE] = "ON";
        break;
      case FUT021Command::OFF:
        result[GroupStateFieldNames::STATE] = "OFF";
        break;
      case FUT021Command::BRIGHTNESS_UP:
        result[GroupStateFieldNames::COMMAND] = "brightness_up";
        break;
      case FUT021Command::BRIGHTNESS_DOWN:
        result[GroupStateFieldNames::COMMAND] = "brightness_down";
        break;
      case FUT021Command::CENTER_SUN:
        result[GroupStateFieldNames::STATE] = "ON";
        break;
      case FUT021Command::ARC_SLIDER: {
        if (arg >= 0x80) {
          // Left half-slider = Brightness (0x96 [150] = 100%, 0xFA [250] = 0%)
          int16_t pct = 250 - (int16_t)arg;
          uint8_t level = (uint8_t)constrain(pct, 0, 100);
          result[GroupStateFieldNames::BRIGHTNESS] = Units::rescale<uint8_t, uint8_t>(level, 255, 100);
          result[GroupStateFieldNames::STATE] = "ON";
        } else {
          // Right half-slider = Color Temp (0x15 [21] = Warm 370 mireds, 0x79 [121] = Cool 153 mireds)
          int16_t coolPct = (int16_t)arg - 21;
          uint8_t clampedCool = (uint8_t)constrain(coolPct, 0, 100);
          result[GroupStateFieldNames::COLOR_TEMP] = Units::whiteValToMireds(100 - clampedCool, 100);
          result[GroupStateFieldNames::STATE] = "ON";
        }
        break;
      }
    }
    return bulbId;
  }
};
