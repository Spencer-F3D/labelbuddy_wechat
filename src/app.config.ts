export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/scan/index',
    'pages/result/index',
    'pages/history/index',
    'pages/favorites/index',
    'pages/qa/index',
    'pages/onboarding/index',
    'pages/settings/index',
  ],
  subpackages: [
    {
      root: 'subpackages/classroom',
      name: 'classroom',
      pages: ['index'],
    },
    {
      root: 'subpackages/fitness',
      name: 'fitness',
      pages: ['index'],
    },
    {
      root: 'subpackages/health',
      name: 'health',
      pages: ['index'],
    },
    {
      root: 'subpackages/privacy',
      name: 'privacy',
      pages: ['index'],
    },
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
