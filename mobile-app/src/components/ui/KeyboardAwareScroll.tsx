// src/components/ui/KeyboardAwareScroll.tsx
// A ScrollView that keeps the focused input above the keyboard.
//
// ── Why KeyboardAvoidingView stopped working ────────────────────────────────
// On Android the keyboard used to be handled by the system: the manifest's
// `adjustResize` shrank the app window, the ScrollView got shorter, and the
// focused field scrolled itself into view. That is why every modal in this
// app passes `behavior={undefined}` on Android — doing anything else would
// have double-counted the keyboard.
//
// Edge-to-edge (Expo SDK 54+, and mandatory from Android 15) ended that. The
// app window now spans the whole screen at all times and is NOT resized for
// the keyboard; the app is expected to read the IME inset and move its own
// content. Nothing in the app did, so the keyboard simply covered whatever
// was underneath it — the password field on Sign In, the lower half of the
// leave form, and so on.
//
// ── What this does instead ──────────────────────────────────────────────────
// It measures the real overlap from the keyboard event:
//
//     overlap = window height − keyboard top (endCoordinates.screenY)
//
// which is self-correcting: if the window DID resize (older Android, or a
// device where adjustResize still applies) the window height has already
// shrunk, the keyboard top equals the window bottom, and the overlap comes
// out as 0 — so this adds nothing and there is no double padding. Where the
// window does not resize, the overlap is the true keyboard height.
//
// That overlap is added as bottom padding so there is somewhere to scroll
// to, then the focused input is measured and scrolled just above the
// keyboard. React Native's own ScrollView cannot do the second part on
// Android, which is why a focused field stayed hidden even with padding.
//
// Angular equivalent: nothing — the browser does this for you.

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from "react-native";

type Props = ScrollViewProps & {
  /** Breathing room left between the field and the keyboard. */
  extraOffset?: number;
};

const SHOW = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const HIDE = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

const KeyboardAwareScroll = forwardRef<ScrollView, Props>(function
KeyboardAwareScroll(
  { children, contentContainerStyle, extraOffset = 28, onScroll, ...rest },
  ref,
) {
  // RN 0.88 types ScrollView as a function component, so the instance type is not `ScrollView`.
  const inner = useRef<any>(null);
  const offsetY = useRef(0);
  const [overlap, setOverlap] = useState(0);

  useImperativeHandle(ref, () => inner.current as ScrollView, []);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offsetY.current = e.nativeEvent.contentOffset.y;
      onScroll?.(e);
    },
    [onScroll],
  );

  /** Scroll the focused field up by however much the keyboard hides it. */
  const revealFocused = useCallback(
    (gap: number) => {
      const node: any = (TextInput.State as any)?.currentlyFocusedInput?.();
      const scroll = inner.current;
      if (!node || !scroll || typeof node.measureInWindow !== "function") return;

      node.measureInWindow((_x: number, y: number, _w: number, h: number) => {
        const windowHeight = Dimensions.get("window").height;
        const visibleBottom = windowHeight - gap - extraOffset;
        const fieldBottom = y + h;

        const hiddenBy = fieldBottom - visibleBottom;
        if (hiddenBy <= 0) return;

        scroll.scrollTo({
          y: Math.max(0, offsetY.current + hiddenBy),
          animated: true,
        });
      });
    },
    [extraOffset],
  );

  useEffect(() => {
    const onShow = (e: any) => {
      const windowHeight = Dimensions.get("window").height;
      const keyboardTop = e?.endCoordinates?.screenY ?? windowHeight;
      const gap = Math.max(0, windowHeight - keyboardTop);

      setOverlap(gap);

      // The padding has to be laid out before there is anywhere to scroll
      // to, so the reveal waits a frame.
      const t = setTimeout(() => revealFocused(gap), 80);
      return () => clearTimeout(t);
    };

    const onHide = () => setOverlap(0);

    const s1 = Keyboard.addListener(SHOW, onShow);
    const s2 = Keyboard.addListener(HIDE, onHide);

    return () => {
      s1.remove();
      s2.remove();
    };
  }, [revealFocused]);

  return (
    <ScrollView
      ref={inner}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="none"
      scrollEventThrottle={16}
      onScroll={handleScroll}
      contentContainerStyle={contentContainerStyle}
      {...rest}
    >
      {children}
      {/* A spacer rather than paddingBottom on the content container: the
          caller's own style already sets that, and overriding it would wipe
          out the form's normal bottom padding whenever the keyboard is down. */}
      <View style={{ height: overlap }} />
    </ScrollView>
  );
});

export default KeyboardAwareScroll;
