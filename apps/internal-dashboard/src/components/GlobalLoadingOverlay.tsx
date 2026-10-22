import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { LoadingOutlined } from "@ant-design/icons";
import { Spin } from "antd";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";

type ReleaseLoading = () => void;
type RunWithLoading = <T>(task: Promise<T> | (() => Promise<T>)) => Promise<T>;

interface GlobalLoadingContextValue {
  isLoading: boolean;
  startLoading: () => ReleaseLoading;
  withLoading: RunWithLoading;
}

const GlobalLoadingContext = createContext<GlobalLoadingContextValue | null>(null);

export function GlobalLoadingProvider({ children }: { children: ReactNode }) {
  const activeMutations = useIsMutating({
    predicate: (mutation) => mutation.meta?.showGlobalLoading !== false,
  });
  const [manualLoadingCount, setManualLoadingCount] = useState(0);
  const [showAutomaticLoading, setShowAutomaticLoading] = useState(false);
  const hasAutomaticLoading = activeMutations > 0;

  useEffect(() => {
    if (!hasAutomaticLoading) {
      setShowAutomaticLoading(false);
      return;
    }

    const timeout = window.setTimeout(() => setShowAutomaticLoading(true), 150);
    return () => window.clearTimeout(timeout);
  }, [hasAutomaticLoading]);

  const startLoading = useCallback(() => {
    let isActive = true;
    setManualLoadingCount((count) => count + 1);

    return () => {
      if (!isActive) return;
      isActive = false;
      setManualLoadingCount((count) => Math.max(0, count - 1));
    };
  }, []);

  const withLoading = useCallback<RunWithLoading>(async (task) => {
    const release = startLoading();
    try {
      return await (typeof task === "function" ? task() : task);
    } finally {
      release();
    }
  }, [startLoading]);

  const isLoading = manualLoadingCount > 0 || showAutomaticLoading;
  const value = useMemo(
    () => ({ isLoading, startLoading, withLoading }),
    [isLoading, startLoading, withLoading],
  );

  return (
    <GlobalLoadingContext.Provider value={value}>
      {children}
      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Loading"
          aria-live="polite"
          className="fixed inset-0 z-[2000] grid place-items-center bg-white/70 backdrop-blur-[2px]"
          role="status"
        >
          <Spin
            indicator={<LoadingOutlined className="!text-4xl !text-brand-500" spin />}
            size="large"
          />
        </div>
      ) : null}
    </GlobalLoadingContext.Provider>
  );
}

export function useGlobalLoading() {
  const context = useContext(GlobalLoadingContext);
  if (!context) {
    throw new Error("useGlobalLoading must be used within GlobalLoadingProvider");
  }
  return context;
}
