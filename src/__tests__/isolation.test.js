import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../App';
import { useHashRoute } from '../hooks/useHashRoute';
import { loadWasmModule } from '../utils/wasmLoader';

jest.mock('../components/Header', () => () => null);
jest.mock('../pages/DevBenchPage', () => () => null);
jest.mock('../pages/UserBenchPage', () => () => null);
jest.mock('../hooks/useHashRoute');
jest.mock('../hooks/usePersistentBenchmarkData', () => ({
  usePersistentBenchmarkData: () => [null, jest.fn()]
}));

describe('cross-origin isolation', () => {
  const originalIsolation = Object.getOwnPropertyDescriptor(window, 'crossOriginIsolated');

  const setIsolation = (value) => {
    Object.defineProperty(window, 'crossOriginIsolated', { configurable: true, value });
  };

  afterEach(() => {
    if (originalIsolation) {
      Object.defineProperty(window, 'crossOriginIsolated', originalIsolation);
    } else {
      delete window.crossOriginIsolated;
    }
    jest.restoreAllMocks();
  });

  test('dev server middleware adds isolation headers', () => {
    const app = { use: jest.fn() };
    require('../setupProxy')(app);
    const res = { setHeader: jest.fn() };
    const next = jest.fn();
    app.use.mock.calls[0][0]({}, res, next);
    expect(res.setHeader).toHaveBeenCalledWith('Cross-Origin-Opener-Policy', 'same-origin');
    expect(res.setHeader).toHaveBeenCalledWith('Cross-Origin-Embedder-Policy', 'require-corp');
    expect(next).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['/dev', false, true],
    ['/dev', true, false],
    ['/user', false, false]
  ])('warning for route %s with isolation %s', (route, isolated, visible) => {
    setIsolation(isolated);
    useHashRoute.mockReturnValue([route, jest.fn()]);
    expect(renderToStaticMarkup(<App />).includes('Cross-origin isolation is unavailable')).toBe(visible);
  });

  test.each(['wasm_threads', 'wasm_openmp', 'wasm_max'])(
    '%s fails before loading when isolation is unavailable',
    async (configId) => {
      setIsolation(false);
      jest.spyOn(console, 'warn').mockImplementation(() => {});
      await expect(loadWasmModule(configId)).rejects.toThrow('requires cross-origin isolation');
    }
  );
});
