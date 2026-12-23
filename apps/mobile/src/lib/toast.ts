type Listener = (text: string) => void;
let listener: Listener | null = null;
/** A short message at the top of the screen. Safe to call from anywhere. */
export const toast = (text: string) => listener?.(text);
export const onToast = (l: Listener) => { listener = l; return () => { if (listener === l) listener = null; }; };
