/** 수집 제외 메뉴 순서 · 이름. 화면 하나 = photon-db 표 하나. 칸 정의는 BE meta 가 준다(BE sample_service src/exclude.py). */
export interface MenuTable {
  name: string;
  label: string;
}

export const EXCLUDE_MENU: MenuTable[] = [
  { name: 'policy_sample_exclude_hash', label: '수집 제외 해시' },
  { name: 'policy_sample_exclude_label', label: '수집 제외 라벨' },
];
