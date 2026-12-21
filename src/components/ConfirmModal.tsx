import { ConfirmModal as CommonConfirmModal } from "@common/components/ConfirmModal";
import type { ComponentProps } from "react";
import { errorMessage } from "../utils/error";

/**
 * 확인 · 취소 창 — common ConfirmModal(처음 포커스 취소, 실패하면 창 안 빨간 상자 · 닫지 않음, danger 면 빨간 확정 단추)에
 * 샘플 앱 오류 문구(BE detail · InputError)를 붙였다.
 */
export function ConfirmModal(props: ComponentProps<typeof CommonConfirmModal>) {
  return <CommonConfirmModal formatError={errorMessage} {...props} />;
}
