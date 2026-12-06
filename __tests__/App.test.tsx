import React from 'react';
import { Text as RNText } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { App } from '@/app/App';
import { RootErrorBoundary } from '@/app/RootErrorBoundary';

function ThrowingChild({ shouldThrow }: { shouldThrow: boolean }): React.JSX.Element {
  if (shouldThrow) {
    throw new Error('Synthetic render crash');
  }
  return <RNText>Healthy Child</RNText>;
}

describe('App', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    ReactTestRenderer.act(() => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
  });

  it('renders correctly via "@/..." alias', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer | undefined;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<App />);
      jest.runAllTimers();
    });
    expect(renderer).toBeDefined();
    const tree = renderer?.toJSON();
    const treeStr = JSON.stringify(tree);
    expect(treeStr.includes('Home') || treeStr.includes('Study Dojo')).toBe(true);

    ReactTestRenderer.act(() => {
      renderer?.unmount();
    });
  });

  it('RootErrorBoundary shows fallback UI with Restart app and recovers on restart', () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const onRestart = jest.fn();
    let shouldThrow = true;

    const Harness = () => <ThrowingChild shouldThrow={shouldThrow} />;

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 360, height: 800 },
            insets: { top: 24, left: 0, right: 0, bottom: 24 },
          }}
        >
          <RootErrorBoundary onRestart={onRestart}>
            <Harness />
          </RootErrorBoundary>
        </SafeAreaProvider>,
      );
    });

    const texts = renderer.root
      .findAllByType(RNText)
      .map(n => String(n.props.children));
    expect(texts).toContain('Something went wrong');
    expect(texts).toContain('Restart app');
    expect(texts).toContain('Synthetic render crash');

    shouldThrow = false;
    const restartBtn = renderer.root.findByProps({ accessibilityLabel: 'Restart app' });
    act(() => {
      restartBtn.props.onPress();
    });

    expect(onRestart).toHaveBeenCalledTimes(1);
    const recoveredTexts = renderer.root
      .findAllByType(RNText)
      .map(n => String(n.props.children));
    expect(recoveredTexts).toContain('Healthy Child');

    act(() => {
      renderer.unmount();
    });
    consoleSpy.mockRestore();
  });
});
