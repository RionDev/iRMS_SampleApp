import { useEffect, useState } from "react";
import { getExcludeMeta } from "../services/policyService";
import type { Meta } from "../types/exclude";
import { loadFailText } from "../utils/error";

let cache: Promise<Meta> | undefined;

/** 수집 제외 표 정의. 한 번만 받는다. 실패하면 다음 화면에서 다시 받는다. (위협정보 앱 useMeta 와 같은 방식) */
export function useExcludeMeta() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const p = (cache ??= getExcludeMeta());
    p.then(
      (m) => alive && setMeta(m),
      (e: unknown) => {
        cache = undefined;
        if (alive) setError(loadFailText(e));
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  return { meta, error };
}
