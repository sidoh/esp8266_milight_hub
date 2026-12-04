export type LightCapability = 'rgb' | 'cct' | 'rgbw' | 'rgb_cct' | 'dimmer';

export type FixtureCategory =
  | 'indoor-bulbs'
  | 'downlights-spotlights'
  | 'magnetic-track-grille'
  | 'outdoor-garden-flood'
  | 'controllers-drivers'
  | 'other';

export type ProtocolEngineType =
  | 'rgbw'
  | 'cct'
  | 'rgb_cct'
  | 'rgb'
  | 'fut089'
  | 'fut091'
  | 'fut020'
  | 'fut100'
  | 'fut021'
  | 'fut093'
  | 'fut090';

export type RemoteTypeId =
  | 'fut096'
  | 'fut095'
  | 'fut007'
  | 'fut092'
  | 'fut098'
  | 'fut089'
  | 'v2_cct'
  | 'fut020'
  | 'fut100'
  | 'fut021'
  | 'fut022'
  | 'fut093'
  | 'fut090';

export interface CatalogFixture {
  id: string;
  sku: string;
  nameKey: string;
  defaultName: string;
  category: FixtureCategory;
  imagePath: string;
  capabilities: LightCapability[];
  supportedEngines: ProtocolEngineType[];
  recommendedRemotes: RemoteTypeId[];
  wattage?: string;
  voltage?: string;
  notes?: string;
}

export interface ZoneVisualAssignment {
  zoneKey: string;
  fixtureId?: string;
  customZoneLabel?: string;
  roomName?: string;
  customImageUrl?: string;
  accentOverride?: string;
}
