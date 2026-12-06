/* global jest */
require('react-native-gesture-handler/jestSetup');
jest.mock('react-native-worklets', () =>
  require('react-native-worklets/src/mock'),
);
jest.mock('react-native-reanimated', () =>
  require('react-native-reanimated/mock'),
);
jest.mock('react-native-safe-area-context', () =>
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@op-engineering/op-sqlite', () => ({
  open: jest.fn(() => ({
    execute: jest.fn(async () => ({ rows: [] })),
    close: jest.fn(),
  })),
}));
jest.mock('@sayem314/react-native-keep-awake', () => ({
  activateKeepAwake: jest.fn(),
  deactivateKeepAwake: jest.fn(),
  useKeepAwake: jest.fn(),
  default: () => null,
}));
jest.mock('@notifee/react-native', () =>
  require('@notifee/react-native/jest-mock'),
);
jest.mock('react-native-haptic-feedback', () => ({
  trigger: jest.fn(),
  HapticFeedbackTypes: {
    impactLight: 'impactLight',
    impactMedium: 'impactMedium',
    notificationSuccess: 'notificationSuccess',
    notificationWarning: 'notificationWarning',
  },
  default: {
    trigger: jest.fn(),
  },
}));
jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/mock/cache',
  DocumentDirectoryPath: '/mock/documents',
  DownloadDirectoryPath: '/mock/download',
  writeFile: jest.fn(async () => {}),
  readFile: jest.fn(async () => ''),
  unlink: jest.fn(async () => {}),
  exists: jest.fn(async () => true),
  stat: jest.fn(async () => ({ size: 100 })),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(async () => []),
  keepLocalCopy: jest.fn(async () => []),
  errorCodes: {
    OPERATION_CANCELED: 'OPERATION_CANCELED',
    IN_PROGRESS: 'ASYNC_OP_IN_PROGRESS',
    UNABLE_TO_OPEN_FILE_TYPE: 'UNABLE_TO_OPEN_FILE_TYPE',
    NULL_PRESENTER: 'NULL_PRESENTER',
  },
  isErrorWithCode: jest.fn(
    err => typeof err === 'object' && err !== null && 'code' in err,
  ),
  types: { allFiles: '*/*' },
}));
jest.mock('react-native-share', () => ({
  __esModule: true,
  default: {
    open: jest.fn(async () => ({ success: true, message: 'shared' })),
  },
}));

const { NativeModules } = require('react-native');
NativeModules.DndModule = {
  isPolicyAccessGranted: jest.fn(async () => true),
  openPolicyAccessSettings: jest.fn(async () => {}),
  getStatus: jest.fn(async () => ({
    granted: true,
    currentFilter: 1,
    ownedByApp: false,
    endsAt: 0,
  })),
  enter: jest.fn(async () => 'applied'),
  exit: jest.fn(async () => 'restored'),
};


