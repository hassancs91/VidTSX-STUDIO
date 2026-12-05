import * as __EXT_three from "/vendor/three.js";
import * as __EXT__react_three_fiber from "/vendor/react-three-fiber.js";

// node_modules/@remotion/three/dist/esm/index.mjs
import { Canvas, useThree } from "/vendor/react-three-fiber.js";
import React2, {
  useCallback,
  useEffect,
  useLayoutEffect as useLayoutEffect2,
  useRef,
  useState
} from "/virtual/react.js";
import {
  Freeze,
  Sequence,
  Internals,
  useCurrentFrame,
  useDelayRender as useDelayRender2,
  useRemotionEnvironment
} from "/virtual/remotion.js";
import { Suspense, useLayoutEffect } from "/virtual/react.js";
import { useDelayRender } from "/virtual/remotion.js";
import { jsx } from "/virtual/react.js/jsx-runtime";
import { NoReactInternals } from "/virtual/remotion.js/no-react";
import { jsx as jsx2, jsxs } from "/virtual/react.js/jsx-runtime";
import { useCallback as useCallback2, useLayoutEffect as useLayoutEffect3, useMemo, useState as useState2 } from "/virtual/react.js";
import {
  Internals as Internals2,
  useCurrentFrame as useCurrentFrame2,
  useDelayRender as useDelayRender3,
  useRemotionEnvironment as useRemotionEnvironment2,
  useVideoConfig
} from "/virtual/remotion.js";
import { NoReactInternals as NoReactInternals2 } from "/virtual/remotion.js/no-react";
import React3, { useState as useState3 } from "/virtual/react.js";
import {
  Internals as Internals3,
  useCurrentFrame as useCurrentFrame3,
  useDelayRender as useDelayRender4,
  useRemotionEnvironment as useRemotionEnvironment3
} from "/virtual/remotion.js";
var Unblocker = () => {
  const { delayRender, continueRender } = useDelayRender();
  if (typeof document !== "undefined") {
    useLayoutEffect(() => {
      const handle = delayRender(`Waiting for <Suspense /> of <ThreeCanvas /> to resolve`);
      return () => {
        continueRender(handle);
      };
    }, [continueRender, delayRender]);
  }
  return null;
};
var SuspenseLoader = ({ children }) => {
  return /* @__PURE__ */ jsx(Suspense, {
    fallback: /* @__PURE__ */ jsx(Unblocker, {}),
    children
  });
};
var validateDimension = NoReactInternals.validateDimension;
var Scale = ({
  width,
  height
}) => {
  const { set, setSize: threeSetSize } = useThree();
  const [setSize] = useState(() => threeSetSize);
  useLayoutEffect2(() => {
    setSize(width, height);
    set({ setSize: () => null });
    return () => set({ setSize });
  }, [setSize, width, height, set]);
  return null;
};
var ManualFrameRenderer = ({ onRendered }) => {
  const { advance } = useThree();
  const frame = useCurrentFrame();
  useEffect(() => {
    advance(performance.now());
    onRendered();
  }, [frame, advance, onRendered]);
  return null;
};
var ThreeCanvasContent = (props) => {
  const {
    children,
    width,
    height,
    style,
    canvasRef,
    resize,
    frameloop,
    onCreated,
    FrameRenderer,
    advanceOnCreated,
    documentationLink: _,
    ...rest
  } = props;
  const { isRendering } = useRemotionEnvironment();
  const { delayRender, continueRender } = useDelayRender2();
  const contexts = Internals.useRemotionContexts();
  const videoEnabled = Internals.useVideoEnabled();
  const frame = useCurrentFrame();
  const createdHold = useRef(null);
  const created = useRef(false);
  useLayoutEffect2(() => {
    if (created.current) {
      return;
    }
    createdHold.current = delayRender("Waiting for <ThreeCanvas/> to be created");
    return () => {
      if (createdHold.current !== null) {
        continueRender(createdHold.current);
        createdHold.current = null;
      }
    };
  }, [delayRender, continueRender]);
  const frameDelayHandle = useRef(null);
  validateDimension(width, "width", "of the <ThreeCanvas /> component");
  validateDimension(height, "height", "of the <ThreeCanvas /> component");
  const actualStyle = {
    width,
    height,
    ...style
  };
  const remotion_onCreated = useCallback((state) => {
    if (isRendering && videoEnabled && advanceOnCreated) {
      state.advance(performance.now());
    }
    created.current = true;
    if (createdHold.current !== null) {
      continueRender(createdHold.current);
      createdHold.current = null;
    }
    onCreated?.(state);
  }, [onCreated, continueRender, isRendering, videoEnabled, advanceOnCreated]);
  useLayoutEffect2(() => {
    if (!isRendering || !videoEnabled || frame === 0) {
      return;
    }
    frameDelayHandle.current = delayRender(`Waiting for R3F to render frame ${frame}`);
    return () => {
      if (frameDelayHandle.current !== null) {
        continueRender(frameDelayHandle.current);
      }
    };
  }, [frame, isRendering, videoEnabled, delayRender, continueRender]);
  const handleRendered = useCallback(() => {
    if (frameDelayHandle.current !== null) {
      continueRender(frameDelayHandle.current);
      frameDelayHandle.current = null;
    }
  }, [continueRender]);
  return /* @__PURE__ */ jsx2(SuspenseLoader, {
    children: /* @__PURE__ */ jsxs(Canvas, {
      ref: canvasRef,
      style: actualStyle,
      ...rest,
      resize: { offsetSize: true, ...resize },
      frameloop: isRendering ? "never" : frameloop ?? "always",
      onCreated: remotion_onCreated,
      children: [
        /* @__PURE__ */ jsx2(Scale, {
          width,
          height
        }),
        /* @__PURE__ */ jsxs(Internals.RemotionContextProvider, {
          contexts,
          children: [
            isRendering && videoEnabled ? /* @__PURE__ */ jsx2(FrameRenderer, {
              onRendered: handleRendered
            }) : null,
            children
          ]
        })
      ]
    })
  });
};
var ThreeCanvasInternals = ({
  from,
  durationInFrames,
  trimBefore,
  playbackRate,
  loop,
  freeze,
  hidden,
  name,
  showInTimeline,
  premountFor,
  postmountFor,
  styleWhilePremounted,
  styleWhilePostmounted,
  style,
  ...props
}) => {
  const {
    effectivePremountFor,
    effectivePostmountFor,
    freezeFrame,
    isPremountingOrPostmounting,
    premountingActive,
    postmountingActive,
    premountingStyle
  } = Internals.usePremounting({
    from: from ?? 0,
    durationInFrames: Internals.resolveSequenceDuration({
      durationInFrames,
      playbackRate,
      loop
    }),
    premountFor: premountFor ?? null,
    postmountFor: postmountFor ?? null,
    style: style ?? null,
    styleWhilePremounted: styleWhilePremounted ?? null,
    styleWhilePostmounted: styleWhilePostmounted ?? null,
    hideWhilePremounted: "opacity"
  });
  return /* @__PURE__ */ jsx2(Freeze, {
    frame: freezeFrame,
    active: isPremountingOrPostmounting,
    children: /* @__PURE__ */ jsx2(Sequence, {
      layout: "none",
      from,
      durationInFrames,
      trimBefore,
      playbackRate,
      loop,
      freeze,
      hidden,
      name: name ?? "<ThreeCanvas>",
      _remotionInternalDocumentationLink: props.documentationLink,
      showInTimeline: showInTimeline ?? false,
      _remotionInternalPremountDisplay: effectivePremountFor || null,
      _remotionInternalPostmountDisplay: effectivePostmountFor || null,
      _remotionInternalIsPremounting: premountingActive,
      _remotionInternalIsPostmounting: postmountingActive,
      children: /* @__PURE__ */ jsx2(ThreeCanvasContent, {
        ...props,
        style: premountingStyle ?? void 0
      })
    })
  });
};
var ThreeCanvas = React2.forwardRef((props, ref) => {
  return /* @__PURE__ */ jsx2(ThreeCanvasInternals, {
    canvasRef: ref,
    ...props,
    FrameRenderer: ManualFrameRenderer,
    advanceOnCreated: true,
    documentationLink: "https://www.remotion.dev/docs/three-canvas"
  });
});
ThreeCanvas.displayName = "ThreeCanvas";
var useInnerVideoTexture = ({
  playbackRate,
  src,
  transparent,
  toneMapped,
  delayRenderRetries,
  delayRenderTimeoutInMilliseconds
}) => {
  const videoEnabled = Internals2.useVideoEnabled();
  const frame = useCurrentFrame2();
  const { fps } = useVideoConfig();
  const mediaStartsAt = Internals2.useMediaStartsAt();
  const currentTime = useMemo(() => {
    return NoReactInternals2.getExpectedMediaFrameUncorrected({
      frame,
      playbackRate,
      startFrom: -mediaStartsAt
    }) / fps;
  }, [frame, playbackRate, mediaStartsAt, fps]);
  const offthreadVideoFrameSrc = useMemo(() => {
    return NoReactInternals2.getOffthreadVideoSource({
      currentTime,
      src,
      transparent,
      toneMapped
    });
  }, [toneMapped, currentTime, src, transparent]);
  const [textLoaderPromise] = useState2(() => import("/vendor/three.js"));
  const [imageTexture, setImageTexture] = useState2(null);
  const { delayRender, continueRender, cancelRender } = useDelayRender3();
  const fetchTexture = useCallback2(() => {
    const imageTextureHandle = delayRender("fetch offthread video frame", {
      retries: delayRenderRetries ?? void 0,
      timeoutInMilliseconds: delayRenderTimeoutInMilliseconds ?? void 0
    });
    let textureLoaded = null;
    let cleanedUp = false;
    textLoaderPromise.then((loader) => {
      new loader.TextureLoader().loadAsync(offthreadVideoFrameSrc).then((texture) => {
        textureLoaded = texture;
        if (cleanedUp) {
          return;
        }
        setImageTexture(texture);
        continueRender(imageTextureHandle);
      }).catch((err) => {
        cancelRender(err);
      });
    });
    return () => {
      cleanedUp = true;
      textureLoaded?.dispose();
      continueRender(imageTextureHandle);
    };
  }, [
    offthreadVideoFrameSrc,
    textLoaderPromise,
    delayRenderRetries,
    delayRenderTimeoutInMilliseconds,
    continueRender,
    delayRender,
    cancelRender
  ]);
  useLayoutEffect3(() => {
    if (!videoEnabled) {
      setImageTexture(null);
      return;
    }
    const cleanup = fetchTexture();
    return () => {
      cleanup();
    };
  }, [offthreadVideoFrameSrc, fetchTexture, videoEnabled]);
  return videoEnabled ? imageTexture : null;
};
function useOffthreadVideoTexture({
  src,
  playbackRate = 1,
  transparent = false,
  toneMapped = true,
  delayRenderRetries,
  delayRenderTimeoutInMilliseconds
}) {
  if (!src) {
    throw new Error("src must be provided to useOffthreadVideoTexture");
  }
  const env = useRemotionEnvironment2();
  const { isRendering, isClientSideRendering } = env;
  if (isClientSideRendering) {
    throw new Error("useOffthreadVideoTexture() cannot be used in client-side rendering.");
  }
  if (!isRendering) {
    throw new Error("useOffthreadVideoTexture() can only be used during rendering. Use useRemotionEnvironment().isRendering to render it conditionally.");
  }
  return useInnerVideoTexture({
    playbackRate,
    src,
    transparent,
    toneMapped,
    delayRenderRetries,
    delayRenderTimeoutInMilliseconds
  });
}
var warned = false;
var warnAboutRequestVideoFrameCallback = () => {
  if (warned) {
    return false;
  }
  warned = true;
  console.warn("Browser does not support requestVideoFrameCallback. Cannot display video.");
};
var useVideoTexture = (videoRef) => {
  const { delayRender, continueRender, cancelRender } = useDelayRender4();
  const videoEnabled = Internals3.useVideoEnabled();
  const environment = useRemotionEnvironment3();
  const { isClientSideRendering } = environment;
  if (isClientSideRendering) {
    throw new Error("useVideoTexture() cannot be used in client side rendering.");
  }
  const [videoTexture, setVideoTexture] = useState3(null);
  const [vidText] = useState3(() => import("/vendor/three.js"));
  const frame = useCurrentFrame3();
  const supported = typeof HTMLVideoElement !== "undefined" && Boolean(HTMLVideoElement.prototype.requestVideoFrameCallback);
  React3.useLayoutEffect(() => {
    if (!videoEnabled || !supported) {
      setVideoTexture(null);
      return;
    }
    const loaded = delayRender(`Waiting for texture in useVideoTexture() to be loaded`);
    const element = videoRef.current;
    let cancelled = false;
    let texture = null;
    const onReady = () => {
      vidText.then(({ VideoTexture }) => {
        if (cancelled) {
          return;
        }
        if (!element) {
          throw new Error("Video not ready");
        }
        texture = new VideoTexture(element);
        element.width = element.videoWidth;
        element.height = element.videoHeight;
        setVideoTexture(texture);
        continueRender(loaded);
      }).catch((err) => {
        if (!cancelled) {
          cancelRender(err);
        }
      });
    };
    if (element && element.readyState >= 2) {
      onReady();
    } else {
      element?.addEventListener("loadeddata", onReady, { once: true });
    }
    return () => {
      cancelled = true;
      element?.removeEventListener("loadeddata", onReady);
      texture?.dispose();
      continueRender(loaded);
    };
  }, [
    videoEnabled,
    supported,
    vidText,
    videoRef,
    delayRender,
    continueRender,
    cancelRender
  ]);
  React3.useEffect(() => {
    const { current } = videoRef;
    if (!videoEnabled || !current) {
      return;
    }
    if (!current.requestVideoFrameCallback) {
      warnAboutRequestVideoFrameCallback();
      return;
    }
    const ready = () => {
    };
    current.requestVideoFrameCallback(ready);
  }, [frame, videoEnabled, videoRef]);
  if (!supported) {
    return null;
  }
  return videoEnabled ? videoTexture : null;
};
var useOffthreadVideoTexture2 = useOffthreadVideoTexture;
var useVideoTexture2 = useVideoTexture;
export {
  ThreeCanvas,
  useOffthreadVideoTexture2 as useOffthreadVideoTexture,
  useVideoTexture2 as useVideoTexture
};
