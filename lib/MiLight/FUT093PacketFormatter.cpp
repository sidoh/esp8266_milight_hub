#include <FUT093PacketFormatter.h>
#include <Units.h>
#include <MiLightCommands.h>

static const uint8_t FUT093_BASES[7] = { 0x00, 0x99, 0x34, 0x57, 0xC2, 0xA3, 0x4D };

void FUT093PacketFormatter::decodePacket(const uint8_t* raw, uint8_t* dec) {
  const uint8_t k = raw[0];
  dec[0] = k;
  for (size_t i = 1; i < 6; i++) {
    dec[i] = (uint8_t)((raw[i] - FUT093_BASES[i]) & 0xFF) ^ k;
  }
  dec[6] = (uint8_t)(raw[6] - k);
}

void FUT093PacketFormatter::encodePacket(uint8_t* pkt) {
  const uint8_t k = pkt[0];
  uint8_t sum = 0;
  for (size_t i = 1; i < 6; i++) {
    sum = (uint8_t)(sum + pkt[i]);
    pkt[i] = (uint8_t)(((pkt[i] ^ k) + FUT093_BASES[i]) & 0xFF);
  }
  pkt[6] = (uint8_t)((sum + FUT093_BASES[6] + pkt[6] + k) & 0xFF);
}

bool FUT093PacketFormatter::canHandle(const uint8_t* packet, const size_t len) {
  if (len != FUT093_PACKET_LEN) {
    return false;
  }
  const uint8_t k = packet[0];
  const uint8_t proto = (uint8_t)((packet[1] - FUT093_BASES[1]) & 0xFF) ^ k;
  return proto == FUT093_PROTOCOL_ID;
}

void FUT093PacketFormatter::initializePacket(uint8_t* packet) {
  packet[0] = sequenceNum;
  packet[1] = FUT093_PROTOCOL_ID;
  packet[2] = (uint8_t)(deviceId >> 8);
  packet[3] = (uint8_t)(deviceId & 0xFF);
  packet[4] = FUT093_CMD_ON;
  packet[5] = 0x00;
  packet[6] = sequenceNum++;
}

void FUT093PacketFormatter::finalizePacket(uint8_t* packet) {
  encodePacket(packet);
}

void FUT093PacketFormatter::command(uint8_t cmd, uint8_t arg) {
  pushPacket();
  currentPacket[4] = cmd;
  currentPacket[5] = arg;
}

void FUT093PacketFormatter::updateStatus(MiLightStatus status, uint8_t groupId) {
  command(status == ON ? FUT093_CMD_ON : FUT093_CMD_OFF, 0x00);
}

void FUT093PacketFormatter::updateBrightness(uint8_t value) {
  uint8_t steps200 = Units::rescale<uint8_t, uint8_t>(constrain(value, (uint8_t)0, (uint8_t)100), 200, 100);
  command(FUT093_CMD_BRIGHTNESS, (uint8_t)(steps200 + 157));
}

void FUT093PacketFormatter::updateTemperature(uint8_t value) {
  uint8_t steps200 = Units::rescale<uint8_t, uint8_t>(constrain(value, (uint8_t)0, (uint8_t)100), 200, 100);
  command(FUT093_CMD_KELVIN, (uint8_t)(steps200 + 200));
}

void FUT093PacketFormatter::updateMode(uint8_t value) {
  switch (value) {
    case 1: command(FUT093_CMD_SCENE_BOOK, 0x00); break;
    case 2: command(FUT093_CMD_SCENE_COFF, 0x00); break;
    case 3: command(FUT093_CMD_SCENE_SUN,  0x00); break;
    case 4: command(FUT093_CMD_MEM_1,      0x00); break;
    case 5: command(FUT093_CMD_MEM_2,      0x00); break;
    default: command(FUT093_CMD_SCENE_BOOK, 0x00); break;
  }
}

void FUT093PacketFormatter::enableNightMode() {
  command(FUT093_CMD_OFF | 0x10, 0x00);
}

BulbId FUT093PacketFormatter::parsePacket(const uint8_t* packet, JsonObject result) {
  uint8_t dec[FUT093_PACKET_LEN];
  decodePacket(packet, dec);

  uint16_t devId = ((uint16_t)dec[2] << 8) | dec[3];
  BulbId bulbId(devId, 0, REMOTE_TYPE_FUT093);

  uint8_t rawCmd = dec[4] & 0x7F;
  bool isHeldCmd = (rawCmd & 0x10) != 0;
  uint8_t baseCmd = rawCmd & 0x0F;
  uint8_t arg = dec[5];

  if (isHeldCmd && baseCmd == FUT093_CMD_ON) {
    result[GroupStateFieldNames::COMMAND] = "pair";
    return bulbId;
  }
  if (isHeldCmd && baseCmd == FUT093_CMD_OFF) {
    result[GroupStateFieldNames::COMMAND] = MiLightCommandNames::NIGHT_MODE;
    return bulbId;
  }

  switch (rawCmd) {
    case FUT093_CMD_ON:
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case FUT093_CMD_OFF:
      result[GroupStateFieldNames::STATE] = "OFF";
      break;
    case FUT093_CMD_SCENE_BOOK:
      result[GroupStateFieldNames::MODE] = 1;
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case FUT093_CMD_SCENE_COFF:
      result[GroupStateFieldNames::MODE] = 2;
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case FUT093_CMD_SCENE_SUN:
      result[GroupStateFieldNames::MODE] = 3;
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case FUT093_CMD_MEM_1:
      result[GroupStateFieldNames::MODE] = 4;
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case FUT093_CMD_MEM_2:
      result[GroupStateFieldNames::MODE] = 5;
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    case FUT093_CMD_BRIGHTNESS: {
      uint8_t pos = (uint8_t)(arg - 157);
      if (pos > 200) pos = (pos < 228) ? 200 : 0;
      result[GroupStateFieldNames::BRIGHTNESS] = Units::rescale<uint8_t, uint8_t>(pos, 255, 200);
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    }
    case FUT093_CMD_KELVIN: {
      uint8_t pos = (uint8_t)(arg - 200);
      if (pos > 200) pos = (pos < 228) ? 200 : 0;
      uint8_t coolPct = Units::rescale<uint8_t, uint8_t>(pos, 100, 200);
      result[GroupStateFieldNames::COLOR_TEMP] = Units::whiteValToMireds(100 - coolPct, 100);
      result[GroupStateFieldNames::STATE] = "ON";
      break;
    }
    default:
      result["button_id"] = rawCmd;
      result["argument"] = arg;
      break;
  }

  return bulbId;
}

void FUT093PacketFormatter::format(uint8_t const* packet, char* buffer) {
  uint8_t dec[FUT093_PACKET_LEN];
  decodePacket(packet, dec);
  buffer += sprintf_P(buffer, PSTR("Key           : %02X\n"), dec[0]);
  buffer += sprintf_P(buffer, PSTR("Protocol      : %02X\n"), dec[1]);
  buffer += sprintf_P(buffer, PSTR("Device ID     : %02X%02X\n"), dec[2], dec[3]);
  buffer += sprintf_P(buffer, PSTR("Command       : %02X\n"), dec[4]);
  buffer += sprintf_P(buffer, PSTR("Argument      : %02X\n"), dec[5]);
  buffer += sprintf_P(buffer, PSTR("Tail          : %02X\n"), dec[6]);
}
