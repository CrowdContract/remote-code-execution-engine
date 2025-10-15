/**
 * CUDA Matrix Multiplication — NVIDIA GPU Demo
 *
 * Multiplies two NxN matrices using parallel GPU threads.
 * Each thread computes one element of the result matrix.
 *
 * This is the canonical GPU workload — the foundation of
 * deep learning (every neural network layer is a matmul).
 */

#include <stdio.h>
#include <stdlib.h>
#include <cuda_runtime.h>
#include <time.h>

#define N 512  // Matrix size: 512x512

// ── GPU Kernel ────────────────────────────────────────────────────────────────
// Each CUDA thread computes one element C[row][col] = sum(A[row][k] * B[k][col])
__global__ void matMulKernel(float *A, float *B, float *C, int n) {
    int row = blockIdx.y * blockDim.y + threadIdx.y;
    int col = blockIdx.x * blockDim.x + threadIdx.x;

    if (row < n && col < n) {
        float sum = 0.0f;
        for (int k = 0; k < n; k++) {
            sum += A[row * n + k] * B[k * n + col];
        }
        C[row * n + col] = sum;
    }
}

// ── CPU Reference ─────────────────────────────────────────────────────────────
void matMulCPU(float *A, float *B, float *C, int n) {
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++) {
            float sum = 0.0f;
            for (int k = 0; k < n; k++)
                sum += A[i * n + k] * B[k * n + j];
            C[i * n + j] = sum;
        }
}

int main() {
    size_t bytes = N * N * sizeof(float);

    // Allocate host memory
    float *h_A = (float*)malloc(bytes);
    float *h_B = (float*)malloc(bytes);
    float *h_C = (float*)malloc(bytes);

    // Initialize matrices with random values
    srand(42);
    for (int i = 0; i < N * N; i++) {
        h_A[i] = (float)rand() / RAND_MAX;
        h_B[i] = (float)rand() / RAND_MAX;
    }

    // ── GPU Execution ─────────────────────────────────────────────────────────
    float *d_A, *d_B, *d_C;
    cudaMalloc(&d_A, bytes);
    cudaMalloc(&d_B, bytes);
    cudaMalloc(&d_C, bytes);

    cudaMemcpy(d_A, h_A, bytes, cudaMemcpyHostToDevice);
    cudaMemcpy(d_B, h_B, bytes, cudaMemcpyHostToDevice);

    // 16x16 thread blocks — 256 threads per block
    dim3 threadsPerBlock(16, 16);
    dim3 blocksPerGrid((N + 15) / 16, (N + 15) / 16);

    // Time the GPU kernel
    cudaEvent_t start, stop;
    cudaEventCreate(&start);
    cudaEventCreate(&stop);

    cudaEventRecord(start);
    matMulKernel<<<blocksPerGrid, threadsPerBlock>>>(d_A, d_B, d_C, N);
    cudaEventRecord(stop);
    cudaEventSynchronize(stop);

    float gpuMs = 0;
    cudaEventElapsedTime(&gpuMs, start, stop);

    cudaMemcpy(h_C, d_C, bytes, cudaMemcpyDeviceToHost);

    // ── Results ───────────────────────────────────────────────────────────────
    printf("=== NVIDIA CUDA Matrix Multiplication ===\n");
    printf("Matrix size:     %dx%d (float32)\n", N, N);
    printf("Total elements:  %d\n", N * N);
    printf("GPU time:        %.3f ms\n", gpuMs);
    printf("GPU GFLOPS:      %.2f\n", (2.0f * N * N * N) / (gpuMs * 1e6));
    printf("C[0][0] = %.6f\n", h_C[0]);
    printf("C[%d][%d] = %.6f\n", N-1, N-1, h_C[N*N-1]);

    // Check for CUDA errors
    cudaError_t err = cudaGetLastError();
    if (err != cudaSuccess) {
        printf("CUDA Error: %s\n", cudaGetErrorString(err));
        return 1;
    }

    printf("\nStatus: SUCCESS — GPU parallel execution complete.\n");

    // Cleanup
    cudaFree(d_A); cudaFree(d_B); cudaFree(d_C);
    free(h_A); free(h_B); free(h_C);
    cudaEventDestroy(start); cudaEventDestroy(stop);

    return 0;
}
