import { describe, expect, it } from "vitest";
import type { DaemonPolicies, PolicyKey } from "../types/daemon";
import { changedOnly, checkPolicyValue, editErrors, editList } from "./policy";

const uint: PolicyKey = { name: "FOLDER_FILE_CAP", kind: "uint", label: "폴더당 파일 수", help: "", min: 1, max: 1000, readonly: null, pattern: null, max_length: null };
const path: PolicyKey = {
  name: "CLUSTER_DIR", kind: "local_path", label: "클러스터 폴더", help: "", min: null, max: null, readonly: null,
  pattern: "^[A-Za-z]:\\\\[^\\s=/]*[^\\\\\\s=/]$", max_length: 200,
};
const data: DaemonPolicies = {
  services: [{
    service: "NpClusmal", host: "250", policy_opt: "", updated_date: null, desc: null, parse_errors: [],
    values: { FOLDER_FILE_CAP: "100", CLUSTER_DIR: "C:\\INCA\\cluster" }, keys: [uint, path],
  }],
};

describe("checkPolicyValue", () => {
  it("빈 값 · 공백 · '=' 는 데몬이 못 읽는다", () => {
    expect(checkPolicyValue(uint, "")).toBe("값을 넣어 주세요");
    expect(checkPolicyValue(uint, "4 ")).toMatch("공백");
    expect(checkPolicyValue(path, "C:\\a=b")).toMatch("'='");
  });
  it("숫자 칸은 숫자 · 범위", () => {
    expect(checkPolicyValue(uint, "abc")).toBe("숫자만 넣어 주세요");
    expect(checkPolicyValue(uint, "0")).toBe("1~1000 사이로 넣어 주세요");
    expect(checkPolicyValue(uint, "+77")).toBeNull();
  });
  it("경로 칸은 BE 가 준 정규식으로", () => {
    expect(checkPolicyValue(path, "C:\\INCA\\cluster2")).toBeNull();
    expect(checkPolicyValue(path, "C:\\INCA\\")).toMatch("드라이브부터");
  });
});

describe("편집 목록", () => {
  it("원래 값과 같은 편집(+100 = 100)은 바뀐 값이 아니다", () => {
    const edits = { NpClusmal: { FOLDER_FILE_CAP: "+100", CLUSTER_DIR: "C:\\INCA\\cluster2" } };
    expect(editList(data, edits)).toEqual([{ service: "NpClusmal", key: "CLUSTER_DIR", from: "C:\\INCA\\cluster", to: "C:\\INCA\\cluster2" }]);
    expect(changedOnly(data, edits)).toEqual({ NpClusmal: { CLUSTER_DIR: "C:\\INCA\\cluster2" } });
  });
  it("틀린 칸은 서비스.키 로 알려 준다", () => {
    expect(editErrors(data, { NpClusmal: { FOLDER_FILE_CAP: "x", NOPE: "1" } })).toEqual({
      "NpClusmal.FOLDER_FILE_CAP": "숫자만 넣어 주세요",
      "NpClusmal.NOPE": "모르는 키",
    });
  });
});
