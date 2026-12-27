(function () {
    // Plain-JavaScript implementations of the shared CPU workloads. They expose the
    // same entry points as the WASM artifacts (fibonacci, count_primes,
    // matrix_multiply), so a workload can run against either without knowing which.
    function fibonacci(n) {
        if (n <= 1)
            return n;
        return fibonacci(n - 1) + fibonacci(n - 2);
    }
    function isPrime(num) {
        if (num <= 1)
            return false;
        if (num <= 3)
            return true;
        if (num % 2 === 0 || num % 3 === 0)
            return false;
        for (let i = 5; i * i <= num; i += 6) {
            if (num % i === 0 || num % (i + 2) === 0)
                return false;
        }
        return true;
    }
    function count_primes(limit) {
        let count = 0;
        for (let i = 0; i < limit; i++)
            if (isPrime(i))
                count++;
        return count;
    }
    // Mirrors matrix_multiply in backend/experiments/physics/assembly/index.ts.
    function multiply(size, TypedArray, one, two, zero) {
        const a = [];
        const b = [];
        for (let i = 0; i < size; i++) {
            a.push(new TypedArray(size).fill(one));
            b.push(new TypedArray(size).fill(two));
        }
        const flat = new TypedArray(size * size);
        for (let i = 0; i < size; i++) {
            for (let j = 0; j < size; j++) {
                let sum = zero;
                for (let k = 0; k < size; k++)
                    sum += a[i][k] * b[k][j];
                flat[i * size + j] = sum;
            }
        }
        return flat;
    }
    const matrix_multiply = (size) => multiply(size, Float64Array, 1, 2, 0);
    // The same algorithms on 64-bit BigInt values (config js_bigint).
    function fibonacciBig(n) {
        if (n <= 1n)
            return n;
        return fibonacciBig(n - 1n) + fibonacciBig(n - 2n);
    }
    function isPrimeBig(num) {
        if (num <= 1n)
            return false;
        if (num <= 3n)
            return true;
        if (num % 2n === 0n || num % 3n === 0n)
            return false;
        for (let i = 5n; i * i <= num; i += 6n) {
            if (num % i === 0n || num % (i + 2n) === 0n)
                return false;
        }
        return true;
    }
    const js = { fibonacci, count_primes, matrix_multiply };
    const js_bigint = {
        fibonacci: (n) => fibonacciBig(BigInt(n)),
        count_primes: (limit) => {
            let count = 0;
            for (let i = 0n; i < BigInt(limit); i++)
                if (isPrimeBig(i))
                    count++;
            return count;
        },
        matrix_multiply: (size) => multiply(size, BigInt64Array, 1n, 2n, 0n),
    };
    globalThis['__benchKernels'] = {
        'fibonacci': fibonacci,
        'count_primes': count_primes,
        'matrix_multiply': matrix_multiply,
    };
})();
