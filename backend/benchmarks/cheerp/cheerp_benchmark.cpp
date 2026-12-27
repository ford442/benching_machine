// Cheerp rack: the same kernels as backend/experiments/emcc_scalar/bench.c.
#include <cheerp/client.h>

static int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

static bool is_prime(int num) {
    if (num <= 1) return false;
    if (num <= 3) return true;
    if (num % 2 == 0 || num % 3 == 0) return false;
    for (int i = 5; i * i <= num; i += 6) {
        if (num % i == 0 || num % (i + 2) == 0) return false;
    }
    return true;
}

[[cheerp::jsexport]]
int fibonacci(int n) {
    return fib(n);
}

[[cheerp::jsexport]]
int count_primes(int limit) {
    int count = 0;
    for (int i = 0; i < limit; i++) count += is_prime(i);
    return count;
}

// Returns the sum of the product's cells: with no result the optimiser could
// drop the multiplication, and callers could not check it.
[[cheerp::jsexport]]
double matrix_multiply(int size) {
    const int cells = size * size;
    double* a = new double[cells];
    double* b = new double[cells];
    double* c = new double[cells];
    for (int i = 0; i < cells; i++) {
        a[i] = 1.0;
        b[i] = 2.0;
    }
    for (int i = 0; i < size; i++) {
        for (int j = 0; j < size; j++) {
            double sum = 0.0;
            for (int k = 0; k < size; k++) sum += a[i * size + k] * b[k * size + j];
            c[i * size + j] = sum;
        }
    }
    double total = 0.0;
    for (int i = 0; i < cells; i++) total += c[i];
    delete[] a;
    delete[] b;
    delete[] c;
    return total;
}
