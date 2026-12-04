/**
 * Audio volontairement désactivé.
 * Les anciens sons étaient synthétisés avec des oscillateurs et ne correspondaient
 * pas à de vrais effets sonores. On conserve cette interface pour ne pas modifier
 * les appels du moteur de jeu.
 */
export class AudioEngine {
  unlock() {}

  setMuted(_muted: boolean) {}

  get isMuted() {
    return true;
  }

  ding() {}
  whoosh() {}
  thud() {}
  combo(_n: number) {}
  cash() {}
  horn() {}
  bell() {}
  click() {}
  fanfare() {}
  zap() {}
}
