import {
  EMERGENCY_CONTACTS,
  EMERGENCY_PROTOCOL_SOURCES,
} from '../../src/data/reviewedKnowledge.ts';
import type { DocumentSource } from '../../src/types/index.ts';

export function getEmergencyContacts() {
  return EMERGENCY_CONTACTS;
}

export function findEmergencyProtocolSourceById(id: string): DocumentSource | undefined {
  return EMERGENCY_PROTOCOL_SOURCES.find((d) => d.id === id);
}
