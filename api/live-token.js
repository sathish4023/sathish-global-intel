/**
 * Phase 6: Gemini Live API Capability & Session Config Endpoint.
 * - Never exposes GEMINI_API_KEY to the client.
 * - Reports whether real-time Gemini Live voice is configured on Vercel.
 */

export default async function handler(req, res) {
  const configured = Boolean(process.env.GEMINI_API_KEY);
  return res.status(200).json({
    ok: true,
    gemini_configured: configured,
    model: 'gemini-2.5-flash-native-audio-preview-12-2025',
    mode: configured ? 'server-grounded-gemini-flash' : 'local-grounded-fallback',
    zero_greeting_enforced: true
  });
}
