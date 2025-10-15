"""
NumPy Matrix Benchmark — AI/ML workload simulation
Demonstrates the kind of computation used in neural network inference.
"""
import time
import random

# Pure Python matrix multiply (no numpy to keep it dependency-free in sandbox)
def matmul(A, B, n):
    C = [[0.0] * n for _ in range(n)]
    for i in range(n):
        for k in range(n):
            for j in range(n):
                C[i][j] += A[i][k] * B[k][j]
    return C

def make_matrix(n):
    return [[random.random() for _ in range(n)] for _ in range(n)]

N = 64  # 64x64 matrix

random.seed(42)
A = make_matrix(N)
B = make_matrix(N)

print(f"=== Python Matrix Benchmark ===")
print(f"Matrix size: {N}x{N}")

start = time.time()
C = matmul(A, B, N)
elapsed = (time.time() - start) * 1000

print(f"Time:        {elapsed:.2f} ms")
print(f"C[0][0]:     {C[0][0]:.6f}")
print(f"C[{N-1}][{N-1}]:   {C[N-1][N-1]:.6f}")
print(f"Status:      SUCCESS")
print()
print("Note: With CUDA this same operation on a 512x512 matrix")
print("runs in ~0.5ms vs ~2000ms on CPU — a 4000x speedup.")
