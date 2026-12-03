#pragma once

#include <PacketFormatter.h>

#define FUT090_PACKET_LEN 11

class FUT090PacketFormatter : public PacketFormatter {
public:
  FUT090PacketFormatter()
    : PacketFormatter(REMOTE_TYPE_FUT090, FUT090_PACKET_LEN, 4)
  { }

  virtual bool canHandle(const uint8_t* packet, const size_t len) override;
  virtual void updateStatus(MiLightStatus status, uint8_t groupId) override;
  virtual void updateBrightness(uint8_t value) override;
  virtual void updateHue(uint16_t value) override;
  virtual void updateColorRaw(uint8_t value) override;
  virtual void updateColorWhite() override;
  virtual void updateTemperature(uint8_t value) override;
  virtual void updateSaturation(uint8_t value) override;
  virtual void updateMode(uint8_t value) override;
  virtual void modeSpeedDown() override;
  virtual void modeSpeedUp() override;
  virtual void pair() override;
  virtual void unpair() override;
  virtual void command(uint8_t command, uint8_t arg) override;

  virtual BulbId parsePacket(const uint8_t* packet, JsonObject result) override;
  virtual void format(uint8_t const* packet, char* buffer) override;

  static void decodeFut090(const uint8_t* raw, uint8_t* dec);
  static void encodeFut090(uint8_t* pkt);

protected:
  virtual void initializePacket(uint8_t* packet) override;
  virtual void finalizePacket(uint8_t* packet) override;
};
