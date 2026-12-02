export type CurtainState = { key: string; covered: boolean };
export type CurtainEvent = { type: 'layout'; key: string } | { type: 'loaded' };

export function initialCurtain(key: string): CurtainState {
  return { key, covered: true };
}

export function curtain(state: CurtainState, event: CurtainEvent): CurtainState {
  if (event.type === 'loaded') return state.covered ? { ...state, covered: false } : state;
  return event.key === state.key ? state : { key: event.key, covered: true };
}
