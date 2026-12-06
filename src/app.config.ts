export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/scan/index',
    'pages/result/index',
    'pages/history/index',
    'pages/classroom/index',
    'pages/qa/index',
    'pages/fitness/index',
    'pages/health/index',
    'pages/onboarding/index',
    'pages/settings/index',
    'pages/privacy/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#185FA5',
    navigationBarTitleText: '營養放大鏡',
    navigationBarTextStyle: 'white',
    backgroundColor: '#f1f5f9',
  },
  permission: {
    'scope.userLocation': {
      desc: '用於搜尋與連線藍牙健康監測裝置',
    },
  },
});
