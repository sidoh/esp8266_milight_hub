#ifndef UNIT_TEST

#include <WiFiManager.h>
#include <ArduinoJson.h>
#include <cstdlib>
#include <FS.h>
#include <IntParsing.h>
#include <LinkedList.h>
#include <LEDStatus.h>
#include <GroupStateStore.h>
#include <MiLightRadioConfig.h>
#include <MiLightRemoteConfig.h>
#include <MiLightHttpServer.h>
#include <Settings.h>
#ifdef ESP32
#include <esp_task_wdt.h>
#endif
#include <MiLightUdpServer.h>
#include <MqttClient.h>
#include <MiLightDiscoveryServer.h>
#include <MiLightClient.h>
#include <BulbStateUpdater.h>
#include <RadioSwitchboard.h>
#include <PacketSender.h>
#include <HomeAssistantDiscoveryClient.h>
#include <TransitionController.h>
#include <ProjectWifi.h>

#include <ESPId.h>

#ifdef ESP8266
  #include <ESP8266mDNS.h>
  #include <ESP8266SSDP.h>
#elif ESP32
  #include "ESP32SSDP.h"
  #include <esp_wifi.h>
  #include <SPIFFS.h>
  #include <ESPmDNS.h>
  #include <SPI.h>
  #include <HspiNRF24MiLightRadio.h>
  #include <V2RFEncoding.h>
  #include <freertos/FreeRTOS.h>
  #include <freertos/task.h>
  #include <freertos/queue.h>
#endif

#include <vector>
#include <memory>
#include "ProjectFS.h"
#include <RemoteRegistry.h>

WiFiManager* wifiManager;
WiFiManagerParameter* wifiStaticIP = NULL;
WiFiManagerParameter* wifiStaticIPNetmask = NULL;
WiFiManagerParameter* wifiStaticIPGateway = NULL;
WiFiManagerParameter* wifiMode = NULL;

static LEDStatus *ledStatus;

Settings settings;
#ifdef ESP32
static volatile uint32_t g_rxUnknownFrames = 0;
static char g_lastUnknownRf[96] = "none";
struct UnkCaptureSlot {
  uint32_t seq;
  uint8_t cfg;
  uint8_t len;
  uint8_t raw[12];
};
static UnkCaptureSlot g_unkRing[16] = {};
static volatile uint32_t g_unkRingSeq = 0;
#endif
static volatile bool g_pendingApplySettings = false;
static String g_lastAppliedHwSig = "";

static String computeHwSettingsSig(Settings& s) {
  String sig;
  sig.reserve(128);
  sig += String(s.cePin) + ":" + String(s.csnPin) + ":" + String((int)s.rf24PowerLevel) + ":";
  sig += String((int)s.rf24ListenChannel) + ":" + s._mqttServer + ":" + s.mqttUsername + ":";
  sig += s.hostname + ":" + String(s.discoveryPort) + ":" + String(s.gatewayConfigs.size()) + ":";
  sig += String(s.rf24Channels.size());
  return sig;
}

struct PendingBridgeRelay {
  bool pending = false;
  uint16_t sourceDeviceId = 0;
  MiLightRemoteType sourceType = REMOTE_TYPE_UNKNOWN;
  uint8_t targetSourceGroup = 0;
  bool fromMasterGroup0 = false;
  char jsonPayload[192] = {0};
};
static PendingBridgeRelay g_pendingBridgeQueue[8];
static uint8_t g_pendingBridgeHead = 0;
static uint8_t g_pendingBridgeTail = 0;

MiLightClient* milightClient = NULL;
RadioSwitchboard* radios = nullptr;
RadioSwitchboard* rxRadios = nullptr;
PacketSender* packetSender = nullptr;
std::shared_ptr<MiLightRadioFactory> radioFactory;
#ifdef ESP32
struct Radio2ScanResult {
  bool scanned = false;
  int csnPin = -1;
  int cePin = -1;
  bool ceHardwiredHigh = false;
};
Radio2ScanResult g_radio2Scan;
std::shared_ptr<HspiNRF24Factory> rxRadioFactory;
uint32_t g_rxPacketsDecoded = 0;
uint32_t g_rxSelfEchoIgnored = 0;
uint32_t g_core0LoopTicks = 0;
String g_lastSniffedSummary = "none";
String g_lastClientCmdSummary = "none";

struct Core0RadioEvent {
  uint8_t packet[16];
  uint8_t packetLen;
  uint8_t radioCfgIx;
  const MiLightRemoteConfig* remoteConfig;
  bool isFromRxSniffer;
  bool isInternalTx;
};

QueueHandle_t g_core0EventQueue = nullptr;
TaskHandle_t g_core0RadioTaskHandle = nullptr;
volatile bool g_pauseCore0Radio = false;
volatile bool g_core0RadioPausedAck = false;
#endif
MiLightHttpServer *httpServer = NULL;
MqttClient* mqttClient = NULL;
bool initialized = false;
MiLightDiscoveryServer* discoveryServer = NULL;
uint8_t currentRadioType = 0;

GroupStateStore* stateStore = NULL;
BulbStateUpdater* bulbStateUpdater = NULL;
TransitionController transitions;

std::vector<std::shared_ptr<MiLightUdpServer>> udpServers;

void initMilightUdpServers() {
  if (! WiFi.isConnected()) {
    return;
  }

  udpServers.clear();

  for (size_t i = 0; i < settings.gatewayConfigs.size(); ++i) {
    const GatewayConfig& config = *settings.gatewayConfigs[i];

    std::shared_ptr<MiLightUdpServer> server = MiLightUdpServer::fromVersion(
      config.protocolVersion,
      milightClient,
      config.port,
      config.deviceId
    );

    if (server == NULL) {
      Serial.print(F("Error creating UDP server with protocol version: "));
      Serial.println(config.protocolVersion);
    } else {
      udpServers.push_back(std::move(server));
      udpServers[i]->begin();
    }
  }

  if (discoveryServer) {
    delete discoveryServer;
    discoveryServer = NULL;
  }
  if (settings.discoveryPort != 0) {
    discoveryServer = new MiLightDiscoveryServer(settings);
    discoveryServer->begin();
  }
}

static portMUX_TYPE g_clientCmdMux = portMUX_INITIALIZER_UNLOCKED;

void processDecodedPacket(uint8_t* packet, const MiLightRemoteConfig& config, bool isFromRxSniffer, bool isInternalTx) {
  StaticJsonDocument<200> buffer;
  JsonObject result = buffer.to<JsonObject>();

  const MiLightRemoteConfig* effectiveCfg = &config;
  if (config.type == REMOTE_TYPE_FUT089 && config.packetFormatter->getPacketLength() == 9) {
    uint8_t decTmp[9];
    memcpy(decTmp, packet, 9);
    V2RFEncoding::decodeV2Packet(decTmp);
    uint16_t peekDevId = ((uint16_t)decTmp[2] << 8) | decTmp[3];
    uint8_t peekCmd = decTmp[4] & 0x7F;
    MiLightRemoteType regType;
    if (peekCmd == 0x08 || (RemoteRegistry::instance().hasTypeOverride(peekDevId, regType) && regType == REMOTE_TYPE_FUT100)) {
      effectiveCfg = &FUT100Config;
    }
  }
  if (config.type == REMOTE_TYPE_FUT020 && config.packetFormatter->getPacketLength() == 6) {
    uint16_t peekId = ((uint16_t)packet[1] << 8) | packet[2];
    MiLightRemoteType regType;
    if (RemoteRegistry::instance().hasTypeOverride(peekId, regType) && regType == REMOTE_TYPE_FUT021) {
      effectiveCfg = &FUT021Config;
    }
  }
  BulbId bulbId = effectiveCfg->packetFormatter->parsePacket(packet, result);

  ledStatus->oneshot(settings.ledModePacket, settings.ledModePacketCount);

  if (bulbId == DEFAULT_BULB_ID) {
    return;
  }

  const MiLightRemoteConfig& remoteConfig =
    *MiLightRemoteConfig::fromType(bulbId.deviceType);

  // Normalize wild V2 slider group bytes (e.g. Z83, Z223 on physical rgb_cct / fut091 / 1-zone remotes)
  bulbId.groupId = RemoteRegistry::instance().resolveGroupId(
    bulbId.deviceId,
    bulbId.groupId,
    (uint8_t)remoteConfig.numGroups
  );

  // If a packet changes brightness, hue, saturation, or kelvin without explicitly setting state,
  // the bulb implicitly turns ON (both on physical Mi-Light bulbs and in GroupStateStore)!
  if (!result.containsKey("state") && !result.containsKey("command") &&
      (result.containsKey("brightness") || result.containsKey("level") ||
       result.containsKey("hue") || result.containsKey("saturation") ||
       result.containsKey("color_temp") || result.containsKey("kelvin"))) {
    result["state"] = "ON";
  }

  // Map virtual ZoneBridge target packets back to their source zone for GroupStateStore & MQTT!
  BulbId effectiveStateBulbId = bulbId;
  for (size_t zbIdx = 0; zbIdx < settings.zoneBridges.size(); zbIdx++) {
    const ZoneBridgeConfig& zb = settings.zoneBridges[zbIdx];
    if (zb.targetDeviceId == bulbId.deviceId &&
        zb.targetType == bulbId.deviceType &&
        zb.targetGroup == bulbId.groupId) {
      effectiveStateBulbId = BulbId(zb.sourceDeviceId, zb.sourceGroup, zb.sourceType);
      break;
    }
  }

  // Always create/persist stateStore entry even on first touch of a zone!
  GroupState* groupState = stateStore->get(effectiveStateBulbId);
  const GroupState stateUpdates(groupState, result);
  if (groupState != NULL) {
    groupState->patch(stateUpdates);
    stateStore->set(effectiveStateBulbId, *groupState);
  } else {
    stateStore->set(effectiveStateBulbId, stateUpdates);
    groupState = stateStore->get(effectiveStateBulbId);
  }

  if (mqttClient) {
    char output[256];
    StaticJsonDocument<256> cleanMqttDoc;
    for (JsonPair kv : result) {
      if (strcmp(kv.key().c_str(), "v2_dec") != 0) {
        cleanMqttDoc[kv.key()] = kv.value();
      }
    }
    serializeJson(cleanMqttDoc, output, sizeof(output));
    const MiLightRemoteConfig* effCfg = MiLightRemoteConfig::fromType(effectiveStateBulbId.deviceType);
    mqttClient->sendUpdate(effCfg ? *effCfg : remoteConfig, effectiveStateBulbId.deviceId, effectiveStateBulbId.groupId, output);

    if (groupState != NULL) {
      bulbStateUpdater->enqueueUpdate(effectiveStateBulbId, *groupState);
    }
  }

  if (httpServer) {
    httpServer->handlePacketSent(packet, remoteConfig, bulbId, result);
  }

  if (isFromRxSniffer) {
#ifdef ESP32
    static uint32_t s_lastV2Sig = 0xFFFFFFFF;
    static uint32_t s_lastV2Ms = 0;
    static uint32_t s_lastFut090Sig = 0xFFFFFFFF;
    static uint32_t s_lastFut090Ms = 0;
    if (remoteConfig.packetFormatter->getPacketLength() == 11) {
      uint8_t dec11[11];
      FUT090PacketFormatter::decodeFut090(packet, dec11);
      uint32_t sig11 = ((uint32_t)bulbId.deviceId << 16) | ((uint32_t)dec11[6] << 8) | ((uint32_t)dec11[4] ^ dec11[5] ^ dec11[9]);
      uint32_t now11 = millis();
      if (sig11 == s_lastFut090Sig && (now11 - s_lastFut090Ms < 140)) {
        return;
      }
      s_lastFut090Sig = sig11;
      s_lastFut090Ms = now11;
    } else if (remoteConfig.packetFormatter->getPacketLength() == 9) {
      uint8_t dec[9];
      memcpy(dec, packet, 9);
      V2RFEncoding::decodeV2Packet(dec);
      uint32_t sig = ((uint32_t)bulbId.deviceId << 16) | ((uint32_t)dec[6] << 8) | ((uint32_t)(dec[4] & 0x7F) ^ dec[5]);
      uint32_t nowMs = millis();
      if (sig == s_lastV2Sig && (nowMs - s_lastV2Ms < 110)) {
        return;
      }
      s_lastV2Sig = sig;
      s_lastV2Ms = nowMs;
    }
    g_rxPacketsDecoded++;
    char summary[80];
    snprintf(summary, sizeof(summary), "0x%04X %s grp=%u", bulbId.deviceId, remoteConfig.name.c_str(), bulbId.groupId);
    g_lastSniffedSummary = summary;
#endif
    if (remoteConfig.packetFormatter->getPacketLength() == 9) {
      uint8_t d9[9];
      memcpy(d9, packet, 9);
      V2RFEncoding::decodeV2Packet(d9);
      char v2Hex[96];
      snprintf(v2Hex, sizeof(v2Hex), "raw=%02X%02X%02X%02X%02X%02X%02X%02X%02X dec=%02X:%02X:%02X%02X:%02X:%02X:%02X:%02X:%02X",
        packet[0], packet[1], packet[2], packet[3], packet[4], packet[5], packet[6], packet[7], packet[8],
        d9[0], d9[1], d9[2], d9[3], d9[4], d9[5], d9[6], d9[7], d9[8]);
      result["v2_dec"] = v2Hex;
    }
    RemoteRegistry::instance().handlePacket(bulbId.deviceId, bulbId.groupId, remoteConfig.name, result);

    // ZoneBridge Sniffer Relay: enqueue for main loop() to avoid re-entrant radio/packetSender lockups
    if (!settings.zoneBridges.empty()) {
      for (size_t zbIdx = 0; zbIdx < settings.zoneBridges.size(); zbIdx++) {
        const ZoneBridgeConfig& zb = settings.zoneBridges[zbIdx];
        if (zb.sourceDeviceId == bulbId.deviceId &&
            zb.sourceType == remoteConfig.type &&
            !(zb.targetDeviceId == zb.sourceDeviceId && zb.targetType == zb.sourceType && zb.targetGroup == zb.sourceGroup) &&
            (zb.sourceGroup == bulbId.groupId || bulbId.groupId == 0)) {
          if (result.containsKey("command")) {
            String c = result["command"].as<String>();
            if (c == "pair" || c == "unpair") continue;
          }
          uint8_t nextHead = (g_pendingBridgeHead + 1) % 8;
          if (nextHead != g_pendingBridgeTail) {
            PendingBridgeRelay& slot = g_pendingBridgeQueue[g_pendingBridgeHead];
            slot.sourceDeviceId = bulbId.deviceId;
            slot.sourceType = remoteConfig.type;
            slot.targetSourceGroup = zb.sourceGroup;
            slot.fromMasterGroup0 = (bulbId.groupId == 0);
            StaticJsonDocument<192> cleanDoc;
            for (JsonPair kv : result) {
              if (strcmp(kv.key().c_str(), "v2_dec") != 0) {
                cleanDoc[kv.key()] = kv.value();
              }
            }
            serializeJson(cleanDoc, slot.jsonPayload, sizeof(slot.jsonPayload));
            slot.pending = true;
            g_pendingBridgeHead = nextHead;
          }
        }
      }
    }
  } else if (!isInternalTx) {
#ifdef ESP32
    char cmdSum[96];
    char resJson[64];
    serializeJson(result, resJson, sizeof(resJson));
    snprintf(cmdSum, sizeof(cmdSum), "0x%04X %s grp=%u %s", bulbId.deviceId, remoteConfig.name.c_str(), bulbId.groupId, resJson);
portENTER_CRITICAL(&g_clientCmdMux);
    g_lastClientCmdSummary = cmdSum;
    portEXIT_CRITICAL(&g_clientCmdMux);
#endif
  }
}

void onPacketSentHandler(uint8_t* packet, const MiLightRemoteConfig& config, bool isInternal) {
#ifdef ESP32
  if (g_core0EventQueue != nullptr && xPortGetCoreID() == 0) {
    Core0RadioEvent ev;
    size_t len = config.packetFormatter->getPacketLength();
    if (len > MILIGHT_MAX_PACKET_LENGTH) len = MILIGHT_MAX_PACKET_LENGTH;
    memcpy(ev.packet, packet, len);
    ev.packetLen = (uint8_t)len;
    ev.remoteConfig = &config;
    ev.isFromRxSniffer = false;
    ev.isInternalTx = isInternal;
    xQueueSend(g_core0EventQueue, &ev, 0);
    return;
  }
#endif
  processDecodedPacket(packet, config, false, isInternal);
}

void pollRadioListenOnce() {
  if (!settings.listenRepeats) {
    return;
  }

  RadioSwitchboard* activeRx = (rxRadios != nullptr) ? rxRadios : radios;
  if (activeRx == nullptr) {
    return;
  }

  if (rxRadios == nullptr && packetSender->isSending()) {
    return;
  }

  static uint32_t lastProtoSwitchMs = 0;
  static size_t heldConfigIx = 2;
  size_t targetConfigIx = heldConfigIx;

  if (rxRadios != nullptr && activeRx->getNumRadios() >= 3) {
    static uint8_t scheduleStep = 0;
    const size_t numCfg = activeRx->getNumRadios();
    const size_t v2Ix = 2 % numCfg;
    const size_t v1Ring[4] = { 0 % numCfg, 1 % numCfg, 3 % numCfg, 4 % numCfg };

    uint32_t nowMs = millis();
    uint32_t dwellMs = (heldConfigIx == v2Ix) ? 46 : 10;
    if (nowMs - lastProtoSwitchMs >= dwellMs) {
      lastProtoSwitchMs = nowMs;
      if ((scheduleStep & 1) == 0) {
        heldConfigIx = v2Ix;
      } else {
        heldConfigIx = v1Ring[(scheduleStep >> 1) & 0x03];
      }
      scheduleStep++;
    }
    targetConfigIx = heldConfigIx;
  } else {
    targetConfigIx = currentRadioType++ % activeRx->getNumRadios();
  }

  std::shared_ptr<MiLightRadio> radio = activeRx->switchRadio(targetConfigIx);
  if (radio == nullptr) {
    return;
  }

  size_t polls = (rxRadios != nullptr) ? 3 : min((size_t)4, (size_t)settings.listenRepeats);

  for (size_t i = 0; i < polls; i++) {
    if (activeRx->available()) {
      uint8_t readPacket[16] = {0};
      size_t packetLen = activeRx->read(readPacket);

      if (rxRadios != nullptr && packetSender != nullptr && packetSender->isRecentLocalTx(readPacket, packetLen)) {
#ifdef ESP32
        g_rxSelfEchoIgnored++;
#endif
        continue;
      }

      const MiLightRemoteConfig* remoteConfig = MiLightRemoteConfig::fromReceivedPacket(
        radio->config(),
        readPacket,
        packetLen
      );

      if (remoteConfig == NULL) {
#ifdef ESP32
        g_rxUnknownFrames++;
        static uint8_t s_lastUnkPkt[16] = {0};
        static size_t s_lastUnkLen = 0;
        static uint32_t s_lastUnkMs = 0;
        uint32_t unkNow = millis();
        if (packetLen == s_lastUnkLen && (unkNow - s_lastUnkMs) < 120 && memcmp(readPacket, s_lastUnkPkt, packetLen) == 0) {
          continue;
        }
        s_lastUnkLen = (packetLen <= 16) ? packetLen : 16;
        memcpy(s_lastUnkPkt, readPacket, s_lastUnkLen);
        s_lastUnkMs = unkNow;

        char hexBuf[56];
        size_t pos = 0;
        for (size_t b = 0; b < packetLen && b < 12 && pos + 4 < sizeof(hexBuf); b++) {
          pos += snprintf(hexBuf + pos, sizeof(hexBuf) - pos, "%s%02X", (b ? " " : ""), readPacket[b]);
        }
        snprintf(g_lastUnknownRf, sizeof(g_lastUnknownRf), "cfg=%u len=%u [%s]", (unsigned)targetConfigIx, (unsigned)packetLen, hexBuf);
#endif
        continue;
      }

#ifdef ESP32
      static uint8_t s_lastRxPkt[16] = {0};
      static size_t s_lastRxLen = 0;
      static uint32_t s_lastRxMs = 0;
      uint32_t rxNow = millis();
      if (packetLen == s_lastRxLen && (rxNow - s_lastRxMs) < 65 && memcmp(readPacket, s_lastRxPkt, packetLen) == 0) {
        continue;
      }
      s_lastRxLen = (packetLen <= 16) ? packetLen : 16;
      memcpy(s_lastRxPkt, readPacket, s_lastRxLen);
      s_lastRxMs = rxNow;

      if (g_core0EventQueue != nullptr && xPortGetCoreID() == 0) {
        Core0RadioEvent ev = {};
        size_t copyLen = (packetLen <= 16) ? packetLen : 16;
        memcpy(ev.packet, readPacket, copyLen);
        ev.packetLen = (uint8_t)copyLen;
        ev.remoteConfig = remoteConfig;
        ev.isFromRxSniffer = true;
        ev.isInternalTx = false;
        xQueueSend(g_core0EventQueue, &ev, 0);
        continue;
      }
#endif
      processDecodedPacket(readPacket, *remoteConfig, true, false);
    }
  }
}

#ifdef ESP32
void drainCore0RadioEvents() {
  if (g_core0EventQueue == nullptr) return;
  Core0RadioEvent ev;
  uint8_t drained = 0;
  while (drained < 16 && xQueueReceive(g_core0EventQueue, &ev, 0) == pdTRUE) {
    if (ev.remoteConfig != nullptr) {
      processDecodedPacket(ev.packet, *ev.remoteConfig, ev.isFromRxSniffer, ev.isInternalTx);
    }
    drained++;
  }
}

void core0RadioTask(void* param) {
  for (;;) {
    if (g_pauseCore0Radio) {
      g_core0RadioPausedAck = true;
      vTaskDelay(pdMS_TO_TICKS(2));
      continue;
    }
    g_core0RadioPausedAck = false;

    bool didWork = false;
    if (packetSender != nullptr) {
      if (packetSender->isSending()) didWork = true;
      while (g_pendingBridgeTail != g_pendingBridgeHead) {
    PendingBridgeRelay& slot = g_pendingBridgeQueue[g_pendingBridgeTail];
    if (slot.pending && milightClient != nullptr) {
      StaticJsonDocument<192> relayDoc;
      if (deserializeJson(relayDoc, slot.jsonPayload) == DeserializationError::Ok) {
        JsonObject relayObj = relayDoc.as<JsonObject>();
        milightClient->setInternalOrigin(true);
        milightClient->prepare(slot.sourceType, slot.sourceDeviceId, slot.targetSourceGroup);
        milightClient->update(relayObj);
        milightClient->setInternalOrigin(false);

        if (slot.fromMasterGroup0 && stateStore != nullptr) {
          BulbId srcZoneBulb(slot.sourceDeviceId, slot.targetSourceGroup, slot.sourceType);
          GroupState* zState = stateStore->get(srcZoneBulb);
          const GroupState zPatch(zState, relayObj);
          if (zState != nullptr) {
            zState->patch(zPatch);
            stateStore->set(srcZoneBulb, *zState);
          } else {
            stateStore->set(srcZoneBulb, zPatch);
          }
        }
      }
      slot.pending = false;
    }
    g_pendingBridgeTail = (g_pendingBridgeTail + 1) % 8;
  }

  packetSender->loop();
    }
    if (radios != nullptr || rxRadios != nullptr) {
      pollRadioListenOnce();
    }
    g_core0LoopTicks++;

    if (!didWork) {
      vTaskDelay(pdMS_TO_TICKS(2));
    } else {
      vTaskDelay(1);
    }
  }
}
#endif

void onUpdateBegin() {
  if (bulbStateUpdater) {
    bulbStateUpdater->disable();
  }
}

void onUpdateEnd() {
  if (bulbStateUpdater) {
    bulbStateUpdater->enable();
  }
}

void applySettings() {
#ifdef ESP32
  if (g_core0RadioTaskHandle != nullptr) {
    g_pauseCore0Radio = true;
    uint32_t waitStart = millis();
    while (!g_core0RadioPausedAck && (millis() - waitStart < 100)) {
      delay(1);
    }
  }
#endif
  if (milightClient) {
    delete milightClient;
  }
  if (mqttClient) {
    delete mqttClient;
    delete bulbStateUpdater;

    mqttClient = NULL;
    bulbStateUpdater = NULL;
  }
  if (stateStore) {
    delete stateStore;
  }
  if (packetSender) {
    delete packetSender;
  }
  if (radios) {
    delete radios;
    radios = nullptr;
  }
  if (rxRadios) {
    delete rxRadios;
    rxRadios = nullptr;
  }

  transitions.setDefaultPeriod(settings.defaultTransitionPeriod);
  radioFactory = MiLightRadioFactory::fromSettings(settings);

  if (radioFactory == NULL) {
    Serial.println(F("ERROR: unable to construct radio factory"));
  }

  stateStore = new GroupStateStore(MILIGHT_MAX_STATE_ITEMS, settings.stateFlushInterval);
  radios = new RadioSwitchboard(radioFactory, stateStore, settings);

#ifdef ESP32
  if (g_radio2Scan.csnPin >= 0) {
    // Live Over-The-Air Loopback Calibration using Radio 1 (VSPI) -> Radio 2 (HSPI)!
    // Tests every safe GPIO & both syncword byte orders until Radio 2 physically receives Radio 1's Mi-Light frame!
    const uint8_t ceCandidates[] = { 4, 2, 16, 17, 27, 26, 25, 33, 32, 5 };
    uint8_t dummyFrame[9] = { 0x25, 0x12, 0x5C, 0x01, 0x00, 0x00, 0x00, 0x00, 0xAA };

    int verifiedCe = -1;
    for (int revOrder = 0; revOrder <= 1 && verifiedCe < 0; revOrder++) {
      HspiNRF24MiLightRadio::reverseSyncwordOrder = (revOrder == 1);

      for (uint8_t candCe : ceCandidates) {
        if (candCe == (uint8_t)g_radio2Scan.csnPin || candCe == settings.cePin || candCe == settings.csnPin || candCe == settings.ledPin) {
          continue;
        }
        // Pull all other candidates LOW so only candCe is HIGH
        for (uint8_t other : ceCandidates) {
          if (other == (uint8_t)g_radio2Scan.csnPin || other == settings.cePin || other == settings.csnPin || other == settings.ledPin) continue;
          pinMode(other, OUTPUT);
          digitalWrite(other, LOW);
        }

        auto testFactory = std::make_shared<HspiNRF24Factory>(candCe, (uint8_t)g_radio2Scan.csnPin);
        if (!testFactory->isReady()) break;

        auto testRx = testFactory->create(MiLightRadioConfig::ALL_CONFIGS[2]);
        testRx->begin(); // Sets Pipe 1 syncword, channel, and pulls candCe HIGH!
        delayMicroseconds(250);

        // Transmit 4 real V2 frames from Radio 1 (VSPI) across LOW/MID/HIGH channels
        radios->switchRadio(2);
        for (int burst = 0; burst < 4; burst++) {
          radios->write(dummyFrame, sizeof(dummyFrame));
        }
        delayMicroseconds(200);

        if (testRx->available()) {
          uint8_t rxBuf[12];
          size_t rxLen = sizeof(rxBuf);
          (rxLen = MILIGHT_MAX_PACKET_LENGTH, testRx->read(rxBuf, rxLen));
          verifiedCe = candCe;
          g_radio2Scan.cePin = candCe;
          break;
        }
        digitalWrite(candCe, LOW);
      }
    }

    // Release non-matching candidate pins back to INPUT
    for (uint8_t other : ceCandidates) {
      if (other == (uint8_t)g_radio2Scan.csnPin || other == settings.cePin || other == settings.csnPin || other == settings.ledPin) continue;
      if ((int)other != g_radio2Scan.cePin) {
        pinMode(other, INPUT);
      }
    }

    // Reset diagnostic counters after boot calibration burst
    HspiNRF24MiLightRadio::rawFifoHits = 0;
    HspiNRF24MiLightRadio::crcPassCount = 0;
    HspiNRF24MiLightRadio::crcFailCount = 0;

    if (g_radio2Scan.cePin >= 0) {
      rxRadioFactory = std::make_shared<HspiNRF24Factory>((uint8_t)g_radio2Scan.cePin, (uint8_t)g_radio2Scan.csnPin);
      if (rxRadioFactory->isReady()) {
        rxRadios = new RadioSwitchboard(rxRadioFactory, stateStore, settings);
      }
    }
  }
#endif
  packetSender = new PacketSender(*radios, settings, onPacketSentHandler);

  milightClient = new MiLightClient(
    *radios,
    *packetSender,
    stateStore,
    settings,
    transitions
  );
  milightClient->onUpdateBegin(onUpdateBegin);
  milightClient->onUpdateEnd(onUpdateEnd);

  if (initialized && settings.mqttServer().length() > 0) {
    mqttClient = new MqttClient(settings, milightClient);
    mqttClient->begin();
    mqttClient->onConnect([]() {
      RemoteRegistry::instance().publishDiscovery();
      if (settings.homeAssistantDiscoveryPrefix.length() > 0) {
        HomeAssistantDiscoveryClient discoveryClient(settings, mqttClient);
        discoveryClient.sendDiscoverableDevices(settings.groupIdAliases);
        discoveryClient.removeOldDevices(settings.deletedGroupIdAliases);

        settings.deletedGroupIdAliases.clear();
      }
    });

    bulbStateUpdater = new BulbStateUpdater(settings, *mqttClient, *stateStore);
  }

  RemoteRegistry::instance().begin(&mqttClient, &milightClient);
    if (mqttClient == NULL && settings.mqttServer().length() > 0) {
    mqttClient = new MqttClient(settings, milightClient);
    mqttClient->begin();
    mqttClient->onConnect([]() {
      RemoteRegistry::instance().publishDiscovery();
      if (settings.homeAssistantDiscoveryPrefix.length() > 0) {
        HomeAssistantDiscoveryClient discoveryClient(settings, mqttClient);
        discoveryClient.sendDiscoverableDevices(settings.groupIdAliases);
        discoveryClient.removeOldDevices(settings.deletedGroupIdAliases);
        settings.deletedGroupIdAliases.clear();
      }
    });
    if (bulbStateUpdater) {
      delete bulbStateUpdater;
    }
    bulbStateUpdater = new BulbStateUpdater(settings, *mqttClient, *stateStore);
  }
  initMilightUdpServers();

  if (ledStatus) {
    ledStatus->changePin(settings.ledPin);
    ledStatus->continuous(settings.ledModeOperating);
  }

  WiFi.hostname(settings.hostname);
#ifdef ESP8266
  WiFiPhyMode_t wifiPhyMode;
  switch (settings.wifiMode) {
    case WifiMode::B: wifiPhyMode = WIFI_PHY_MODE_11B; break;
    case WifiMode::G: wifiPhyMode = WIFI_PHY_MODE_11G; break;
    default:
    case WifiMode::N: wifiPhyMode = WIFI_PHY_MODE_11N; break;
  }
  WiFi.setPhyMode(wifiPhyMode);
#elif ESP32
  switch (settings.wifiMode) {
    case WifiMode::B: esp_wifi_set_protocol(WIFI_IF_STA, WIFI_PROTOCOL_11B); break;
    case WifiMode::G: esp_wifi_set_protocol(WIFI_IF_STA, WIFI_PROTOCOL_11G); break;
    default:
    case WifiMode::N: esp_wifi_set_protocol(WIFI_IF_STA, WIFI_PROTOCOL_11N); break;
  }
  esp_wifi_set_bandwidth(WIFI_IF_STA, WIFI_BW_HT20);
  g_pauseCore0Radio = false;
  if (g_core0EventQueue == nullptr) {
    g_core0EventQueue = xQueueCreate(32, sizeof(Core0RadioEvent));
  }
  if (g_core0RadioTaskHandle == nullptr && g_core0EventQueue != nullptr) {
    xTaskCreatePinnedToCore(
      core0RadioTask,
      "RadioCore0",
      6144,
      nullptr,
      3,
      &g_core0RadioTaskHandle,
      0
    );
  }
#endif
}

bool shouldRestart() {
  if (! settings.isAutoRestartEnabled()) {
    return false;
  }
  return settings.getAutoRestartPeriod()*60*1000 < millis();
}

void wifiExtraSettingsChange() {
  settings.wifiStaticIP = wifiStaticIP->getValue();
  settings.wifiStaticIPNetmask = wifiStaticIPNetmask->getValue();
  settings.wifiStaticIPGateway = wifiStaticIPGateway->getValue();
  settings.wifiMode = Settings::wifiModeFromString(wifiMode->getValue());
  settings.save();
  delay(1000);
  ESP.restart();
}

#ifdef ESP32

static uint8_t hspiReadReg(SPIClass& hspi, uint8_t csn, uint8_t reg) {
  hspi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(csn, LOW);
  delayMicroseconds(5);
  hspi.transfer(reg & 0x1F);
  uint8_t val = hspi.transfer(0xFF);
  digitalWrite(csn, HIGH);
  hspi.endTransaction();
  delayMicroseconds(5);
  return val;
}

static void hspiWriteReg(SPIClass& hspi, uint8_t csn, uint8_t reg, uint8_t val) {
  hspi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(csn, LOW);
  delayMicroseconds(5);
  hspi.transfer(0x20 | (reg & 0x1F));
  hspi.transfer(val);
  digitalWrite(csn, HIGH);
  hspi.endTransaction();
  delayMicroseconds(5);
}

static void hspiCmd(SPIClass& hspi, uint8_t csn, uint8_t cmd) {
  hspi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
  digitalWrite(csn, LOW);
  delayMicroseconds(5);
  hspi.transfer(cmd);
  digitalWrite(csn, HIGH);
  hspi.endTransaction();
  delayMicroseconds(5);
}

void scanSecondRadioPins() {
  const uint8_t rawCandidates[] = { 27, 26, 25, 33, 32, 15, 4, 5, 16, 17, 2 };
  std::vector<uint8_t> cands;
  for (uint8_t p : rawCandidates) {
    if (p == settings.cePin || p == settings.csnPin || p == settings.ledPin) continue;
    cands.push_back(p);
    pinMode(p, INPUT_PULLUP);
  }
  delay(2);

  SPIClass hspi(HSPI);
  hspi.begin(14, 12, 13, -1);

  for (uint8_t p : cands) {
    pinMode(p, OUTPUT);
    digitalWrite(p, HIGH);
    delayMicroseconds(10);

    hspiWriteReg(hspi, p, 0x05, 0x2A);
    uint8_t r1 = hspiReadReg(hspi, p, 0x05);
    hspiWriteReg(hspi, p, 0x05, 0x15);
    uint8_t r2 = hspiReadReg(hspi, p, 0x05);

    if (r1 == 0x2A && r2 == 0x15) {
      hspiWriteReg(hspi, p, 0x05, 0x02);
      g_radio2Scan.csnPin = p;
      digitalWrite(p, HIGH);
      break;
    }
    pinMode(p, INPUT_PULLUP);
  }

  if (g_radio2Scan.csnPin >= 0) {
    uint8_t csn = (uint8_t)g_radio2Scan.csnPin;
    for (uint8_t q : cands) {
      if (q != csn) pinMode(q, INPUT_PULLDOWN);
    }
    delay(2);

    hspiWriteReg(hspi, csn, 0x00, 0x0A); // PWR_UP=1, EN_CRC=1, PRIM_RX=0 (PTX)
    delay(5);                            // Crystal oscillator startup
    hspiWriteReg(hspi, csn, 0x01, 0x00); // EN_AA=0 (no ACK needed for TX_DS)
    hspiWriteReg(hspi, csn, 0x04, 0x00); // SETUP_RETR=0
    hspiWriteReg(hspi, csn, 0x05, 0x7C); // Channel 124 (2.524 GHz)
    hspiWriteReg(hspi, csn, 0x06, 0x00); // -18 dBm min power, 1 Mbps
    hspiCmd(hspi, csn, 0xE1);            // FLUSH_TX
    hspiWriteReg(hspi, csn, 0x07, 0x70); // Clear STATUS flags

    // Queue 4-byte dummy TX payload
    hspi.beginTransaction(SPISettings(4000000, MSBFIRST, SPI_MODE0));
    digitalWrite(csn, LOW);
    delayMicroseconds(5);
    hspi.transfer(0xA0);
    for (int i = 0; i < 4; i++) hspi.transfer(0x55);
    digitalWrite(csn, HIGH);
    hspi.endTransaction();

    delayMicroseconds(600);
    if (hspiReadReg(hspi, csn, 0x07) & 0x20) {
      g_radio2Scan.ceHardwiredHigh = true;
    } else {
      for (uint8_t q : cands) {
        if (q == csn) continue;
        pinMode(q, OUTPUT);
        digitalWrite(q, HIGH);
        delayMicroseconds(30);
        digitalWrite(q, LOW);
        delayMicroseconds(600);

        uint8_t st = hspiReadReg(hspi, csn, 0x07);
        uint8_t fifo = hspiReadReg(hspi, csn, 0x17);
        if ((st & 0x20) || (fifo & 0x10)) {
          g_radio2Scan.cePin = q;
          break;
        }
        pinMode(q, INPUT_PULLDOWN);
      }
    }

    // Power down cleanly & release unused test pins
    hspiCmd(hspi, csn, 0xE1);
    hspiWriteReg(hspi, csn, 0x07, 0x70);
    hspiWriteReg(hspi, csn, 0x00, 0x08);
    for (uint8_t q : cands) {
      if (q == csn) {
        pinMode(q, OUTPUT);
        digitalWrite(q, HIGH);
      } else if ((int)q == g_radio2Scan.cePin) {
        pinMode(q, OUTPUT);
        digitalWrite(q, LOW);
      } else {
        pinMode(q, INPUT);
      }
    }
  } else {
    for (uint8_t q : cands) pinMode(q, INPUT);
  }

  hspi.end();
  g_radio2Scan.scanned = true;
}
#endif
void aboutHandler(JsonDocument& json) {
  JsonObject mqtt = json.createNestedObject(FPSTR("mqtt"));
  mqtt[FPSTR("configured")] = (mqttClient != nullptr);

  if (mqttClient) {
    mqtt[FPSTR("connected")] = mqttClient->isConnected();
    mqtt[FPSTR("status")] = mqttClient->getConnectionStatusString();
  }
#ifdef ESP32
  JsonObject r2 = json.createNestedObject("radio2");
  r2["scanned"] = g_radio2Scan.scanned;
  r2["dual_rx_active"] = (rxRadios != nullptr);
  r2["csn_pin"] = g_radio2Scan.csnPin;
  r2["ce_pin"] = g_radio2Scan.cePin;
  r2["rev_syncword"] = HspiNRF24MiLightRadio::reverseSyncwordOrder;
  r2["patch_rev"] = "all-proto-v15";
    r2["last_crc_fail"] = (const char*)HspiNRF24MiLightRadio::lastCrcFailSample;
    r2["raw_fifo_hits"] = HspiNRF24MiLightRadio::rawFifoHits;
  r2["crc_pass"] = HspiNRF24MiLightRadio::crcPassCount;
  r2["crc_fail"] = HspiNRF24MiLightRadio::crcFailCount;
  r2["rx_packets_decoded"] = g_rxPacketsDecoded;
  r2["self_echo_ignored"] = g_rxSelfEchoIgnored;
  r2["unknown_frames"] = g_rxUnknownFrames;
    r2["last_unknown_rf"] = (const char*)g_lastUnknownRf;
        r2["last_sniffed"] = g_lastSniffedSummary;
  char safeCmdBuf[96] = {0};
  portENTER_CRITICAL(&g_clientCmdMux);
  size_t rawLen = strnlen(g_lastClientCmdSummary.c_str(), sizeof(safeCmdBuf) - 1);
  size_t outIdx = 0;
  for (size_t i = 0; i < rawLen && outIdx + 1 < sizeof(safeCmdBuf); i++) {
    uint8_t ch = (uint8_t)g_lastClientCmdSummary.c_str()[i];
    if (ch >= 0x20 && ch <= 0x7E) {
      safeCmdBuf[outIdx++] = (char)ch;
    }
  }
  safeCmdBuf[outIdx] = '\0';
  portEXIT_CRITICAL(&g_clientCmdMux);
  {
    String cleanCmd;
    cleanCmd.reserve(g_lastClientCmdSummary.length());
    for (size_t c = 0; c < g_lastClientCmdSummary.length(); c++) {
      uint8_t ch = (uint8_t)g_lastClientCmdSummary[c];
      if (ch >= 0x20 && ch <= 0x7E) {
        cleanCmd += (char)ch;
      }
    }
    r2["last_client_cmd"] = cleanCmd;
  }
  r2["core0_task_active"] = (g_core0RadioTaskHandle != nullptr);
  r2["core0_ticks"] = g_core0LoopTicks;
  r2["tx_coalesced"] = packetSender ? packetSender->coalescedPackets() : 0;
#endif
}

void onGroupDeleted(const BulbId& id) {
  if (mqttClient != NULL) {
    mqttClient->sendState(
      *MiLightRemoteConfig::fromType(id.deviceType),
      id.deviceId,
      id.groupId,
      ""
    );
  }
}


#ifndef EXPAND_AND_QUOTE
#define EXPAND_AND_QUOTE_STR(s) #s
#define EXPAND_AND_QUOTE(s) EXPAND_AND_QUOTE_STR(s)
#endif

void setupMdns() {
  String mdnsHost = settings.hostname.length() > 0 ? settings.hostname : "milight-hub";
  #ifdef ESP8266
    MDNS.close();
  #elif defined(ESP32)
    MDNS.end();
  #endif
  if (!MDNS.begin(mdnsHost.c_str())) {
    Serial.println(F("Error setting up MDNS responder"));
    return;
  }
  String espIdStr = String(getESPId());
  MDNS.addService("http", "tcp", 80);
  MDNS.addService("milight-hub", "tcp", 80);
  MDNS.addServiceTxt("milight-hub", "tcp", "version", EXPAND_AND_QUOTE(MILIGHT_HUB_VERSION));
  MDNS.addServiceTxt("milight-hub", "tcp", "id", espIdStr.c_str());
  #ifdef ESP32
    MDNS.addServiceTxt("milight-hub", "tcp", "variant", "esp32");
  #elif defined(ESP8266)
    MDNS.addServiceTxt("milight-hub", "tcp", "variant", "esp8266");
  #endif
}

void postConnectSetup() {
  if (initialized) return;
  initialized = true;
  applySettings();

  delete wifiManager;
  wifiManager = NULL;
  setupMdns();

  SSDP.setSchemaURL("description.xml");
  SSDP.setHTTPPort(80);
  SSDP.setName("ESP8266 MiLight Gateway");
  SSDP.setSerialNumber(getESPId());
  SSDP.setURL("/");
  SSDP.setDeviceType("upnp:rootdevice");
  SSDP.begin();

  httpServer = new MiLightHttpServer(settings, milightClient, stateStore, packetSender, radios, transitions);
  g_lastAppliedHwSig = computeHwSettingsSig(settings);
  httpServer->onSettingsSaved([]() {
    String nextSig = computeHwSettingsSig(settings);
    if (nextSig != g_lastAppliedHwSig) {
      g_lastAppliedHwSig = nextSig;
      g_pendingApplySettings = true;
    }
  });
  httpServer->onGroupDeleted(onGroupDeleted);
  httpServer->onAbout(aboutHandler);
  httpServer->on("/description.xml", HTTP_GET, []() {
#pragma GCC diagnostic push
#pragma GCC diagnostic ignored "-Wdeprecated-declarations"
    SSDP.schema(httpServer->client());
#pragma GCC diagnostic pop
  });
  httpServer->begin();

  transitions.addListener(
      [](const BulbId& bulbId, GroupStateField field, uint16_t value) {
          StaticJsonDocument<100> buffer;
          const char* fieldName = GroupStateFieldHelpers::getFieldName(field);
          buffer[fieldName] = value;
          milightClient->prepare(bulbId.deviceType, bulbId.deviceId, bulbId.groupId);
          milightClient->update(buffer.as<JsonObject>());
      }
  );

  initMilightUdpServers();


  Serial.printf_P(PSTR("Setup complete (version %s)\n"), QUOTE(MILIGHT_HUB_VERSION));
}

void setup() {
  Serial.begin(9600);
#ifdef ESP32
  WiFi.mode(WIFI_STA); // init LwIP mbox before any Settings/HTTP/MQTT/WiFi calls
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  esp_task_wdt_init(15, true);
  esp_task_wdt_add(NULL);
#endif
  String ssid = "ESP" + String(getESPId());

  #ifdef ESP8266
    if (! ProjectFS.begin()) {
      Serial.println(F("Failed to mount file system"));
    }
  #else
    if (! ProjectFS.begin(true)) {
      Serial.println(F("Failed to mount file system"));
    }
  #endif

    pinMode(0, INPUT_PULLUP);
  delay(100);
  if (digitalRead(0) == LOW) {
    Serial.println(F("[SAFE-BOOT] BOOT button held! Deleting corrupt /config.json..."));
    ProjectFS.remove("/config.json");
    delay(1000);
  }
  Settings::load(settings);
#ifdef ESP32
  scanSecondRadioPins();
#endif
  
  ESPMH_SETUP_WIFI(settings);
  applySettings();

  ledStatus = new LEDStatus(settings.ledPin);
  ledStatus->continuous(settings.ledModeWifiConfig);

  wifiManager = new WiFiManager();
  wifiManager->setBreakAfterConfig(true);
  wifiManager->setSaveConfigCallback(wifiExtraSettingsChange);
  wifiManager->setConfigPortalBlocking(false);
  wifiManager->setConnectTimeout(20);
  wifiManager->setConnectRetries(5);

  wifiStaticIP = new WiFiManagerParameter(
    "staticIP",
    "Static IP (Leave blank for dhcp)",
    settings.wifiStaticIP.c_str(),
    MAX_IP_ADDR_LEN
  );
  wifiManager->addParameter(wifiStaticIP);

  wifiStaticIPNetmask = new WiFiManagerParameter(
    "netmask",
    "Netmask (required if IP given)",
    settings.wifiStaticIPNetmask.c_str(),
    MAX_IP_ADDR_LEN
  );
  wifiManager->addParameter(wifiStaticIPNetmask);

  wifiStaticIPGateway = new WiFiManagerParameter(
    "gateway",
    "Default Gateway (optional, only used if static IP)",
    settings.wifiStaticIPGateway.c_str(),
    MAX_IP_ADDR_LEN
  );
  wifiManager->addParameter(wifiStaticIPGateway);

  wifiMode = new WiFiManagerParameter(
    "wifiMode",
    "WiFi Mode (b/g/n)",
    settings.wifiMode == WifiMode::B ? "b" : settings.wifiMode == WifiMode::G ? "g" : "n",
    1
  );
  wifiManager->addParameter(wifiMode);

  if (settings.wifiStaticIP.length() > 0) {
    Serial.printf_P(PSTR("We have a static IP: %s\n"), settings.wifiStaticIP.c_str());
    IPAddress _ip, _subnet, _gw;
    _ip.fromString(settings.wifiStaticIP);
    _subnet.fromString(settings.wifiStaticIPNetmask);
    _gw.fromString(settings.wifiStaticIPGateway);
    wifiManager->setSTAStaticIPConfig(_ip,_gw,_subnet);
  }

  wifiManager->setConfigPortalTimeout(180);
  wifiManager->setConfigPortalTimeoutCallback([]() {
      ledStatus->continuous(settings.ledModeWifiFailed);
      Serial.println(F("Wifi config portal timed out.  Restarting..."));
      delay(10000);
      ESP.restart();
  });

  if (wifiManager->autoConnect(ssid.c_str(), "milightHub")) {
    ledStatus->continuous(settings.ledModeOperating);
    Serial.println(F("Wifi connected succesfully\n"));
    WiFi.mode(WIFI_STA);
    postConnectSetup();
  }
}

void loop() {
#ifdef ESP32
  esp_task_wdt_reset();
  if (ESP.getFreeHeap() < 24000) {
    Serial.println(F("[SELF-HEAL] Critical low heap (<24KB) — restarting cleanly..."));
    ESP.restart();
  }
  static unsigned long wifiLostSince = 0;
  static unsigned long lastWifiRetry = 0;
  if (WiFi.getMode() == WIFI_STA) {
    if (WiFi.isConnected()) {
      wifiLostSince = 0;
    } else if (initialized) {
      unsigned long nowMs = millis();
      if (wifiLostSince == 0) wifiLostSince = nowMs;
      if (nowMs - lastWifiRetry >= 15000UL) {
        lastWifiRetry = nowMs;
        Serial.println(F("[SELF-HEAL] WiFi link dropped — triggering WiFi.reconnect()"));
        WiFi.reconnect();
      }
      if (nowMs - wifiLostSince >= 90000UL) {
        Serial.println(F("[SELF-HEAL] WiFi offline >90s — rebooting hub cleanly..."));
        ESP.restart();
      }
    }
  }
#endif
  ledStatus->handle();

  if (shouldRestart()) {
    Serial.println(F("Auto-restart triggered. Restarting..."));
    ESP.restart();
  }

  if (wifiManager) {
    wifiManager->process();
  }

  if (WiFi.getMode() == WIFI_STA && WiFi.isConnected()) {
    postConnectSetup();

    for (auto & udpServer : udpServers) {
      udpServer->handleClient();
    }
    #ifdef ESP8266
      MDNS.update();
      #endif
      httpServer->handleClient();

  if (g_pendingApplySettings) {
    g_pendingApplySettings = false;
    applySettings();
    setupMdns();
  }
    if (mqttClient) {
      mqttClient->handleClient();
      if (mqttClient->isConnected() && bulbStateUpdater) {
        bulbStateUpdater->loop();
      }
    }

    RemoteRegistry::instance().tick();

    if (discoveryServer) {
      discoveryServer->handleClient();
    }

#ifdef ESP32
    if (g_core0RadioTaskHandle != nullptr) {
      drainCore0RadioEvents();
    } else {
      pollRadioListenOnce();
      packetSender->loop();
    }
#else
    pollRadioListenOnce();
    packetSender->loop();
#endif
    stateStore->limitedFlush();
    transitions.loop();
  }
}

#endif
