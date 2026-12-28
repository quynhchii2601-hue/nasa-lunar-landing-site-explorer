"""Private Arb worker entrypoint. The supervisor assigns OS limits before start."""

import hashlib
import json
import sys
from pathlib import Path


def main():
    source, target = map(Path, sys.argv[1:])
    if source.stat().st_size > 2*1024**2: raise ValueError('request too large')
    body = source.read_bytes()
    identity = hashlib.sha256(body).hexdigest()
    try:
        from .arb_adapter import Limits
        from .arb_engine import DEM, horizon
        request = json.loads(body)
        if set(request) - {'layers','query','limits'}: raise ValueError('unsupported request fields')
        layers = [DEM(**layer) for layer in request['layers']]
        result = horizon(layers, **request['query'], limits=Limits(**request.get('limits', {})))
        data = dict(status=result.status, reason=result.reason, coverage_certified=result.coverage_certified,
                    lower_witness=str(result.lower_witness) if result.lower_witness is not None else None,
                    upper=str(result.upper) if result.coverage_certified else None,
                    width_deg=str(result.upper-result.lower_witness) if result.coverage_certified else None,
                    bits=result.bits, nodes=result.nodes, leaf_count=len(result.leaves),
                    event_count=len(result.events), corner_count=len(result.corner_candidates))
    except MemoryError:
        data = dict(status='unresolved_budget', reason='native_memory_limit', lower_witness=None,
                    upper=None, coverage_certified=False)
    except (ValueError, TypeError, KeyError, ImportError) as error:
        data = dict(status='unresolved_topology', reason='worker_input_or_dependency', error=str(error),
                    lower_witness=None, upper=None, coverage_certified=False)
    data['request_sha256'] = identity
    target.write_text(json.dumps(data, allow_nan=False), encoding='utf-8')


if __name__ == '__main__': main()
