/** 다른 앱 주소로 지금 탭을 넘긴다 (앱마다 따로 빌드된 SPA 라 라우터 이동이 아닌 페이지 이동). 테스트에서 모킹한다 */
export function goTo(url: string) {
  window.location.assign(url);
}
