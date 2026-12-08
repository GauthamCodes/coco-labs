// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';
import { claimWarmWorker } from '../arena/worker_pool';
import type { ConceptRequest, FromWorker } from '../arena/protocol';
import { pinnedBase, workerPathsReady } from '../offline/updates';
import type { Concept, Frames, Inputs } from './model';

export function useConcept<K extends Concept>(kind: K, inputs: Inputs<K>) {
  const options = JSON.stringify(inputs);
  const wanted = useRef(options);
  const request = useRef<(() => void) | null>(null);
  const [result, setResult] = useState<{ options: string; data: Frames[K] } | null>(null);
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let worker: Worker | undefined;
    let closed = false;
    let sent: string | undefined;
    let busy = false;
    let id = 0;
    const send = () => {
      if (!worker || busy || sent === wanted.current) return;
      sent = wanted.current;
      busy = true;
      const base = pinnedBase();
      const message: ConceptRequest = { type: 'concept', id: ++id, kind, options: sent,
        assetsBase: `${base}generated/`, pyodideBase: `${base}generated/pyodide/` };
      worker.postMessage(message);
    };
    const fail = (message: string) => {
      busy = false;
      setError(message);
    };
    request.current = send;
    const start = async () => {
      if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') {
        fail('This browser cannot run the model. You can still open the lesson or the ROS 2 evidence below.');
        return;
      }
      await workerPathsReady();
      if (closed) return;
      worker = claimWarmWorker(true);
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type !== 'concept_done' || data.id !== id) return;
        busy = false;
        if (sent === wanted.current) {
          if (data.error || !data.result) fail(data.error ?? 'The model returned no result.');
          else {
            setError('');
            setResult({ options: sent, data: JSON.parse(data.result) as Frames[K] });
          }
        }
        send();
      };
      worker.onerror = () => fail('The model stopped. Try again to start a new run.');
      send();
    };
    void start().catch(() => {
      if (!closed) fail('The model could not start. Check your connection and try again.');
    });
    return () => {
      closed = true;
      request.current = null;
      worker?.terminate();
    };
  }, [kind, attempt]);
  useEffect(() => {
    wanted.current = options;
    request.current?.();
  }, [options]);
  return { data: result?.data, ready: result?.options === options && !error, error, retry: () => {
    setError('');
    setResult(null);
    retry(n => n + 1);
  } };
}
