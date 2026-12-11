import type { SampleSummary } from '../types/sample';

/**
 * 한도를 넘으면 등록일이 오래된 샘플부터 버리고 최신 max 개만 남긴다.
 * register_date 는 "YYYY-MM-DD HH:MM:SS" 라 문자열 비교로 순서가 맞고,
 * 같으면 id 가 큰(나중에 들어온) 쪽을 남긴다. 한도 이하면 그대로 돌려준다.
 */
export function keepNewest(items: SampleSummary[], max: number): SampleSummary[] {
  if (items.length <= max) return items;
  return [...items]
    .sort((a, b) =>
      a.register_date === b.register_date
        ? b.id - a.id
        : a.register_date < b.register_date
          ? 1
          : -1,
    )
    .slice(0, max);
}
