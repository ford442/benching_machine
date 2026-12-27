use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn fibonacci(n: i32) -> i32 {
    if n <= 1 { n } else { fibonacci(n - 1) + fibonacci(n - 2) }
}

// Same workload as matrix_multiply in backend/experiments/physics/assembly/index.ts.
// Returns the sum of the product's cells: with no result the optimiser could drop
// the multiplication, and callers could not check it.
#[wasm_bindgen]
pub fn matrix_multiply(size: usize) -> f64 {
    let a = vec![vec![1.0f64; size]; size];
    let b = vec![vec![2.0f64; size]; size];
    let mut c = vec![vec![0.0f64; size]; size];
    for i in 0..size {
        for j in 0..size {
            let mut sum = 0.0;
            for k in 0..size {
                sum += a[i][k] * b[k][j];
            }
            c[i][j] = sum;
        }
    }
    c.iter().flatten().sum()
}

fn is_prime(num: i32) -> bool {
    if num <= 1 { return false; }
    if num <= 3 { return true; }
    if num % 2 == 0 || num % 3 == 0 { return false; }
    let mut i = 5;
    while i * i <= num {
        if num % i == 0 || num % (i + 2) == 0 { return false; }
        i += 6;
    }
    true
}

#[wasm_bindgen]
pub fn count_primes(limit: i32) -> i32 {
    (0..limit).filter(|&n| is_prime(n)).count() as i32
}
