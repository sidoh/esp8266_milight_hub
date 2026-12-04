#ifdef ESP32
#include <HspiNRF24MiLightRadio.h>

#define PL1167_CRC_POLY 0x8408

static uint32_t hashPayload(const uint8_t* pkt, size_t len) {
  uint32_t h = 2166136261u;
  for (size_t i = 0; i < len; i++) {
    h ^= pkt[i];
    h *= 16777619u;
  }
  return h;
}

uint32_t HspiNRF24MiLightRadio::rawFifoHits = 0;
uint32_t HspiNRF24MiLightRadio::crcPassCount = 0;
uint32_t HspiNRF24MiLightRadio::crcFailCount = 0;
char HspiNRF24MiLightRadio::lastCrcFailSample[64] = "none";
bool HspiNRF24MiLightRadio::reverseSyncwordOrder = false;

HspiNRF24MiLightRadio::HspiNRF24MiLightRadio(
  SPIClass& spi, uint8_t cePin, uint8_t csnPin, const MiLightRadioConfig& config
) : _spi(spi), _cePin(cePin), _csnPin(csnPin), _config(config)
  , _rxLen((uint8_t)((config.packetLength == 9) ? 14 : (config.packetLength + 1 + 2)))
  , _chanCursor(1)
  , _lastHopUs(0)
  , _prevPacketId(0), _prevPacketMs(0)
  , _candHash(0), _candMs(0)
  , _dupes_received(0), _waiting(false)
{
  if (MiLightRadioConfig::SYNCWORD_LENGTH < 5) _rxLen++;
}

uint8_t HspiNRF24MiLightRadio::readReg(uint8_t reg) {
  _spi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(_csnPin, LOW);
  _spi.transfer(reg & 0x1F);
  uint8_t val = _spi.transfer(0xFF);
  digitalWrite(_csnPin, HIGH);
  _spi.endTransaction();
  return val;
}

void HspiNRF24MiLightRadio::writeReg(uint8_t reg, uint8_t val) {
  _spi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(_csnPin, LOW);
  _spi.transfer(0x20 | (reg & 0x1F));
  _spi.transfer(val);
  digitalWrite(_csnPin, HIGH);
  _spi.endTransaction();
}

void HspiNRF24MiLightRadio::writeSyncwordReg(uint8_t reg, const uint8_t* buf, size_t len) {
  _spi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(_csnPin, LOW);
  _spi.transfer(0x20 | (reg & 0x1F));
  if (reverseSyncwordOrder) {
    for (size_t i = len; i > 0; i--) _spi.transfer(buf[i - 1]);
  } else {
    for (size_t i = 0; i < len; i++) _spi.transfer(buf[i]);
  }
  digitalWrite(_csnPin, HIGH);
  _spi.endTransaction();
}

void HspiNRF24MiLightRadio::readPayload(uint8_t* buf, size_t len) {
  _spi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(_csnPin, LOW);
  _spi.transfer(0x61);
  for (size_t i = 0; i < len; i++) buf[i] = _spi.transfer(0xFF);
  digitalWrite(_csnPin, HIGH);
  _spi.endTransaction();
}

void HspiNRF24MiLightRadio::flushRx() {
  _spi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(_csnPin, LOW);
  _spi.transfer(0xE2);
  digitalWrite(_csnPin, HIGH);
  _spi.endTransaction();
}

int HspiNRF24MiLightRadio::begin() {
  _waiting = false;
  digitalWrite(_cePin, LOW);
  writeReg(0x00, 0x03);
  delay(5);
  writeReg(0x01, 0x00);
  writeReg(0x02, 0x02);
  writeReg(0x03, (MiLightRadioConfig::SYNCWORD_LENGTH == 5) ? 0x03 : 0x02);
  writeReg(0x04, 0x00);
  writeReg(0x06, 0x07);
  writeReg(0x1C, 0x00);
  writeReg(0x1D, 0x00);
  return configure();
}

int HspiNRF24MiLightRadio::configure() {
  _waiting = false;
  digitalWrite(_cePin, LOW);
  writeReg(0x00, 0x03);
  writeReg(0x02, 0x02);
  writeSyncwordReg(0x0B, _config.syncwordBytes, MiLightRadioConfig::SYNCWORD_LENGTH);
  writeReg(0x12, _rxLen);
  writeReg(0x05, 2 + _config.channels[1]);
  flushRx();
  writeReg(0x07, 0x70);
  digitalWrite(_cePin, HIGH);
  delayMicroseconds(130);
  return 0;
}

bool HspiNRF24MiLightRadio::available() {
  if (_waiting) {
    _dupes_received = 255;
    return true;
  }

  for (int slot = 0; slot < 3; slot++) {
    uint8_t status = readReg(0x07);
    uint8_t fifoStatus = readReg(0x17);
    if (status == 0xFF || fifoStatus == 0xFF || fifoStatus == 0x00) {
      return false;
    }
    bool rxEmpty = (fifoStatus & 0x01) != 0;
    if (rxEmpty && !(status & 0x40)) {
      break;
    }

    rawFifoHits++;
    uint8_t tmp[32];
    memset(tmp, 0, sizeof(tmp));
    size_t readLen = (_rxLen <= sizeof(tmp)) ? _rxLen : sizeof(tmp);
    readPayload(tmp, readLen);
    writeReg(0x07, 0x40);

    for (size_t i = 0; i < readLen; i++) {
      tmp[i] = reverseBits(tmp[i]);
    }

    uint8_t declaredLen = tmp[0];
    bool crcOk = false;
    size_t validPayloadBytes = 0;

    if (declaredLen >= 5 && declaredLen <= 11 && (size_t)(declaredLen + 3U) <= readLen) {
      size_t pLen = (size_t)declaredLen + 1U;
      uint16_t crc = calcCrc(tmp, pLen);
      uint16_t recvCrc = ((uint16_t)tmp[pLen + 1] << 8) | tmp[pLen];
      if (crc == recvCrc) {
        crcOk = true;
        validPayloadBytes = pLen;
      }
    }

    if (crcOk && validPayloadBytes > 1 && validPayloadBytes <= sizeof(_packet)) {
      crcPassCount++;
      uint32_t pktHash = hashPayload(tmp, validPayloadBytes);
      uint32_t nowMs = millis();

      if (pktHash == _prevPacketId && (nowMs - _prevPacketMs < 120)) {
        _dupes_received++;
        continue;
      }

      _prevPacketId = pktHash;
      _prevPacketMs = nowMs;
      memcpy(_packet, tmp, validPayloadBytes);
      _dupes_received = 255;
      _waiting = true;
      return true;
    } else {
      crcFailCount++;
      snprintf(
        lastCrcFailSample, sizeof(lastCrcFailSample),
        "%02X %02X %02X %02X %02X %02X %02X %02X %02X %02X %02X %02X",
        tmp[0], tmp[1], tmp[2], tmp[3], tmp[4], tmp[5], tmp[6], tmp[7], tmp[8], tmp[9], tmp[10], tmp[11]
      );
      digitalWrite(_cePin, LOW);
      flushRx();
      writeReg(0x07, 0x70);
      digitalWrite(_cePin, HIGH);
      break;
    }
  }

  return false;
}

int HspiNRF24MiLightRadio::read(uint8_t frame[], size_t &frame_length) {
  if (!_waiting) {
    frame_length = 0;
    return -1;
  }
  size_t pktLen = _packet[0];
  if (pktLen > 12) pktLen = 12;
  frame_length = pktLen;
  memcpy(frame, _packet + 1, pktLen);
  _waiting = false;
  _dupes_received = 0;
  return (int)pktLen;
}

uint16_t HspiNRF24MiLightRadio::calcCrc(const uint8_t* data, size_t data_length) {
  uint16_t state = 0;
  for (size_t i = 0; i < data_length; i++) {
    uint8_t b = data[i];
    for (int j = 0; j < 8; j++) {
      state = ((b ^ state) & 0x01) ? ((state >> 1) ^ PL1167_CRC_POLY) : (state >> 1);
      b >>= 1;
    }
  }
  return state;
}
#endif
