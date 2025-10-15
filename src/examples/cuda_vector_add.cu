/**
 * CUDA Vector Addition — Hello World of GPU programming
 * Adds two arrays of 1 million floats in parallel on the GPU.
 */

#include <stdio.h>
#include <cuda_runtime.h>

#define N 1000000

__global__ void vectorAdd(float *A, float *B, float *C, int n) {
    int i = blockDim.x * blockIdx.x + threadIdx.x;
    if (i < n) C[i] = A[i] + B[i];
}

int main() {
    size_t bytes = N * sizeof(float);

    float *h_A = (float*)malloc(bytes);
    float *h_B = (float*)malloc(bytes);
    float *h_C = (float*)malloc(bytes);

    for (int i = 0; i < N; i++) { h_A[i] = i * 1.0f; h_B[i] = i * 2.0f; }

    float *d_A, *d_B, *d_C;
    cudaMalloc(&d_A, bytes);
    cudaMalloc(&d_B, bytes);
    cudaMalloc(&d_C, bytes);

    cudaMemcpy(d_A, h_A, bytes, cudaMemcpyHostToDevice);
    cudaMemcpy(d_B, h_B, bytes, cudaMemcpyHostToDevice);

    int threadsPerBlock = 256;
    int blocksPerGrid   = (N + threadsPerBlock - 1) / threadsPerBlock;

    cudaEvent_t start, stop;
    cudaEventCreate(&start); cudaEventCreate(&stop);
    cudaEventRecord(start);

    vectorAdd<<<blocksPerGrid, threadsPerBlock>>>(d_A, d_B, d_C, N);

    cudaEventRecord(stop);
    cudaEventSynchronize(stop);
    float ms = 0;
    cudaEventElapsedTime(&ms, start, stop);

    cudaMemcpy(h_C, d_C, bytes, cudaMemcpyDeviceToHost);

    // Verify
    int errors = 0;
    for (int i = 0; i < N; i++)
        if (h_C[i] != h_A[i] + h_B[i]) errors++;

    printf("=== CUDA Vector Addition ===\n");
    printf("Elements:   %d\n", N);
    printf("GPU time:   %.3f ms\n", ms);
    printf("Errors:     %d\n", errors);
    printf("Result[0]:  %.1f (expected %.1f)\n", h_C[0], h_A[0] + h_B[0]);
    printf("Result[99]: %.1f (expected %.1f)\n", h_C[99], h_A[99] + h_B[99]);
    printf("Status: %s\n", errors == 0 ? "SUCCESS" : "FAILED");

    cudaFree(d_A); cudaFree(d_B); cudaFree(d_C);
    free(h_A); free(h_B); free(h_C);
    return errors == 0 ? 0 : 1;
}
