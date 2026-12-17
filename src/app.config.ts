export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/camera/index',
    'pages/scan/index',
    'pages/result/index',
    'pages/history/index',
    'pages/favorites/index',
    'pages/qa/index',
    'pages/onboarding/index',
    'pages/settings/index',
    'subpackages/classroom/index',
    'subpackages/fitness/index',
    'subpackages/health/index',
    'subpackages/privacy/index',
  ],
  window: {
    navigationStyle: 'custom',
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#185FA5',
    navigationBarTitleText: 'LabelBuddy AI',
    navigationBarTextStyle: 'white',
    backgroundColor: '#F7F5F0',
    backgroundColorContent: '#F7F5F0',
    backgroundColorTop: '#F7F5F0',
    backgroundColorBottom: '#F7F5F0',
  },
  permission: {
    'scope.userLocation': {
      desc: '用於搜尋與連線藍牙健康監測裝置',
    },
  },
});
