/* Native driver: bench <iters> file.js... */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

void *bench_alloc(size_t n);
int bench_init(void);
int bench_compile(const char *src, size_t len, uint64_t *hash, uint64_t *size);

static double now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return ts.tv_sec * 1e3 + ts.tv_nsec / 1e6;
}

static int cmp(const void *a, const void *b)
{
    double x = *(const double *)a, y = *(const double *)b;
    return (x > y) - (x < y);
}

int main(int argc, char **argv)
{
    int iters = atoi(argv[1]);
    if (bench_init()) { fprintf(stderr, "init failed\n"); return 1; }
    for (int f = 2; f < argc; f++) {
        FILE *fp = fopen(argv[f], "rb");
        if (!fp) { perror(argv[f]); return 1; }
        fseek(fp, 0, SEEK_END);
        long len = ftell(fp);
        fseek(fp, 0, SEEK_SET);
        char *src = bench_alloc(len + 1);
        if (fread(src, 1, len, fp) != (size_t)len) { perror("read"); return 1; }
        src[len] = 0;
        fclose(fp);
        uint64_t hash = 0, size = 0;
        if (bench_compile(src, len, &hash, &size)) { fprintf(stderr, "%s: compile failed\n", argv[f]); return 1; }
        double *t = malloc(sizeof(double) * iters);
        for (int i = 0; i < iters; i++) {
            double t0 = now_ms();
            if (bench_compile(src, len, NULL, NULL)) return 1;
            t[i] = now_ms() - t0;
        }
        qsort(t, iters, sizeof(double), cmp);
        const char *base = strrchr(argv[f], '/');
        printf("%-20s %8ld bytes  bytecode %8llu bytes hash %016llx  min %8.2f ms  median %8.2f ms  %6.1f MB/s\n",
               base ? base + 1 : argv[f], len, (unsigned long long)size, (unsigned long long)hash,
               t[0], t[iters / 2], len / 1e3 / t[iters / 2]);
        free(t);
        free(src);
    }
    return 0;
}
