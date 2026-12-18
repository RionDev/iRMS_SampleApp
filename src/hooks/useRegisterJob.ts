import { useCallback, useEffect, useRef, useState } from 'react';
import { getRegisterJob } from '../services/registerService';
import type { RegisterJob } from '../types/register';
import { errorMessage } from '../utils/error';
import { jobDone } from '../utils/register';

export const POLL_MS = 1000;

/**
 * 샘플 등록 작업을 progress.done == total 까지 1초마다 다시 읽는다 (패턴 앱 tools useJob 과 같은 방식 —
 * 앞 요청이 끝난 뒤 다음을 걸고, 작업이 바뀌거나 화면을 떠나면 늦게 온 응답은 버린다).
 */
export function useRegisterJob(initial: RegisterJob | null) {
  const [job, setJob] = useState<RegisterJob | null>(initial);
  const [error, setError] = useState<string | null>(null);
  const gen = useRef(0);
  const jobId = initial?.job_id ?? null;

  useEffect(() => {
    gen.current += 1;
    const my = gen.current;
    setJob(initial);
    setError(null);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      if (!jobId || my !== gen.current) return;
      try {
        const j = await getRegisterJob(jobId);
        if (my !== gen.current) return;
        setJob(j);
        setError(null);
        if (!jobDone(j)) timer = setTimeout(() => void tick(), POLL_MS);
      } catch (e) {
        if (my !== gen.current) return;
        setError(errorMessage(e));
        timer = setTimeout(() => void tick(), POLL_MS); // 잠깐 끊긴 것 — 계속 본다
      }
    };
    if (initial && !jobDone(initial)) timer = setTimeout(() => void tick(), POLL_MS);
    return () => {
      gen.current += 1;
      if (timer) clearTimeout(timer);
    };
    // initial 은 새 작업일 때만 바뀐다 (jobId 와 같이)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  /** 등록 뒤 결과 · 지금 상태를 다시 읽기 */
  const refresh = useCallback(async () => {
    if (!jobId) return;
    const my = gen.current;
    try {
      const j = await getRegisterJob(jobId);
      if (my === gen.current && j) setJob(j);
    } catch {
      /* 결과 표는 apply 응답으로 이미 보인다 */
    }
  }, [jobId]);

  return { job, error, refresh };
}
