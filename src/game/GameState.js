/** The screens the game can be on, and the only ways between them. */
const FLOW = {
  boot: ['menu'], menu: ['loading'], loading: ['playing', 'menu'], playing: ['paused', 'dead', 'complete', 'loading', 'menu'], paused: ['playing', 'loading', 'menu'], dead: ['playing', 'menu', 'loading'], complete: ['loading', 'menu'],
};
export class GameState {
  constructor(onChange) { this.current = 'boot'; this.onChange = onChange; }
  is(...s) { return s.includes(this.current); }
  can(to) { return FLOW[this.current].includes(to); }
  go(to) { if (to === this.current) return true; if (!this.can(to)) return false; const from = this.current; this.current = to; this.onChange?.(to, from); return true; }
}
