import apiClient from "@common/services/apiClient";
import type { Page } from "@common/types/pagination";
import type { DaemonPolicies, PolicyEdits } from "../types/daemon";
import type { Meta, Row } from "../types/exclude";

/** sample-service 의 데몬 정책 · 샘플 수집 제외 API (photon-db 에 쓰는 API 는 이것뿐) */
const BASE = "/api/sample";

/** 데몬 정책 — 250 데몬 3개(NpClusmal · NpRegiMal · NpSigExt) 값 · 편집 명세 */
export async function listDaemonPolicies(): Promise<DaemonPolicies> {
  return (await apiClient.get<DaemonPolicies>(`${BASE}/daemon-policies`)).data;
}

/** 바꿀 키만 보낸다. 데몬이 못 읽는 값 · 어긋난 짝은 BE 400 */
export async function updateDaemonPolicies(changes: PolicyEdits): Promise<DaemonPolicies> {
  return (await apiClient.put<DaemonPolicies>(`${BASE}/daemon-policies`, { changes })).data;
}

/** 수집 제외 표 2개(policy_sample_exclude_hash · policy_sample_exclude_label)의 칸 정의 */
export async function getExcludeMeta(): Promise<Meta> {
  return (await apiClient.get<Meta>(`${BASE}/tables/meta`)).data;
}

/** filters: q(글자 칸 부분 일치) + 숫자 칸 일치 조건(예 enable) */
export async function listRows(
  table: string,
  filters: Record<string, string | number | undefined>,
  cursor?: string,
  snapshotIdx?: number,
  size = 50,
): Promise<Page<Row>> {
  const res = await apiClient.get<Page<Row>>(`${BASE}/tables/${table}`, { params: { ...filters, cursor, snapshot_idx: snapshotIdx, size } });
  return res.data;
}

export async function createRow(table: string, body: Record<string, unknown>): Promise<Row> {
  return (await apiClient.post<Row>(`${BASE}/policies/${table}`, body)).data;
}

export async function updateRow(table: string, id: number, body: Record<string, unknown>): Promise<Row> {
  return (await apiClient.put<Row>(`${BASE}/policies/${table}/${id}`, body)).data;
}

export async function deleteRow(table: string, id: number): Promise<void> {
  await apiClient.delete(`${BASE}/policies/${table}/${id}`);
}
