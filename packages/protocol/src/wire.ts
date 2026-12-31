/** The health and readiness marker shared by daemons, clients and type servers. */
export function markerOf(body: unknown): unknown {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>).openHandoff : undefined;
}

/** Only the platform may implement these actions. */
export function isReservedActionName(name: string): boolean {
  return name.startsWith('open-handoff.');
}
