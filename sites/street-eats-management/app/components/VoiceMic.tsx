import type { Role } from "@/lib/auth/roles";
import { usesBackOffice } from "@/lib/auth/roles";
import { voiceActionsFor } from "@/lib/voice/rules";
import VoiceCommand from "./VoiceCommand";

/** The microphone button, for every role that uses the back office and may give at least one voice command. Kitchen users do not get it. */
export default function VoiceMic({ role }: { role: Role }) {
  const actions = voiceActionsFor(role);
  return usesBackOffice(role) && actions.length ? <VoiceCommand actions={actions} /> : null;
}
