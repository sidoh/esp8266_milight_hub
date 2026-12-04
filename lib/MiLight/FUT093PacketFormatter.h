#pragma once

#include <PacketFormatter.h>

#define FUT093_PACKET_LEN 7
#define FUT093_PROTOCOL_ID 0x21

enum MiLightFUT093Command {
  FUT093_CMD_ON         = 0x01,
  FUT093_CMD_OFF        = 0x02,
  FUT093_CMD_SCENE_BOOK = 0x03,
  FUT093_CMD_SCENE_COFF = 0x04,
  FUT093_CMD_SCENE_SUN  = 0x05,
  FUT093_CMD_MEM_1      = 0x06,
  FUT093_CMD_MEM_2      = 0x07,
  FUT093_CMD_KELVIN     = 0x0E,
  FUT093_CMD_BRIGHTNESS = 0x0F
};

class FUT093PacketFormatter : public PacketFormatter {
public:
  FUT093PacketFormatter()
    : PacketFormatter(REMOTE_TYPE_FUT093, FUT093_PACKET_LEN, 4)
  { }

  virtual bool canHandle(const uint8_t* packet, const size_t len) override;
  virtual void updateStatus(MiLightStatus status, uint8_t groupId) override;
  virtual void updateBrightness(uint8_t value) override;
  virtual void updateTemperature(uint8_t value) override;
  virtual void updateMode(uint8_t value) override;
  virtual void enableNightMode() override;
  virtual void command(uint8_t command, uint8_t arg) override;

  virtual BulbId parsePacket(const uint8_t* packet, JsonObject result) override;
  virtual void format(uint8_t const* packet, char* buffer) override;

  static void decodePacket(const uint8_t* raw, uint8_t* decoded);
  static void encodePacket(uint8_t* packet);

protected:
  virtual void initializePacket(uint8_t* packet) override;
  virtual void finalizePacket(uint8_t* packet) override;
};
