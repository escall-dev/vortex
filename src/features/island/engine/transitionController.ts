export class TransitionController {
  private appearanceTimer: ReturnType<typeof setTimeout> | null = null;
  private dismissalTimer: ReturnType<typeof setTimeout> | null = null;
  private autoDismissTimer: ReturnType<typeof setTimeout> | null = null;
  private nativeShrinkTimer: ReturnType<typeof setTimeout> | null = null;

  scheduleAppearance(delayMs: number, onComplete: () => void): void {
    this.clearAppearance();
    if (delayMs <= 0) {
      onComplete();
      return;
    }
    this.appearanceTimer = setTimeout(() => {
      this.appearanceTimer = null;
      onComplete();
    }, delayMs);
  }

  clearAppearance(): void {
    if (this.appearanceTimer !== null) {
      clearTimeout(this.appearanceTimer);
      this.appearanceTimer = null;
    }
  }

  scheduleDismissal(delayMs: number, onComplete: () => void): void {
    this.clearDismissal();
    if (delayMs <= 0) {
      onComplete();
      return;
    }
    this.dismissalTimer = setTimeout(() => {
      this.dismissalTimer = null;
      onComplete();
    }, delayMs);
  }

  clearDismissal(): void {
    if (this.dismissalTimer !== null) {
      clearTimeout(this.dismissalTimer);
      this.dismissalTimer = null;
    }
  }

  scheduleAutoDismiss(delayMs: number, onDismiss: () => void): void {
    this.clearAutoDismiss();
    if (delayMs <= 0) return;
    this.autoDismissTimer = setTimeout(() => {
      this.autoDismissTimer = null;
      onDismiss();
    }, delayMs);
  }

  clearAutoDismiss(): void {
    if (this.autoDismissTimer !== null) {
      clearTimeout(this.autoDismissTimer);
      this.autoDismissTimer = null;
    }
  }

  scheduleNativeShrink(delayMs: number, onShrink: () => void): void {
    this.clearNativeShrink();
    if (delayMs <= 0) {
      onShrink();
      return;
    }
    this.nativeShrinkTimer = setTimeout(() => {
      this.nativeShrinkTimer = null;
      onShrink();
    }, delayMs);
  }

  clearNativeShrink(): void {
    if (this.nativeShrinkTimer !== null) {
      clearTimeout(this.nativeShrinkTimer);
      this.nativeShrinkTimer = null;
    }
  }

  clearAll(): void {
    this.clearAppearance();
    this.clearDismissal();
    this.clearAutoDismiss();
    this.clearNativeShrink();
  }
}
