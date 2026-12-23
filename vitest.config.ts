import { configDefaults, defineConfig } from "vitest/config";

/** Copies of the project below .builds have tests of their own, which are older than the code. */
export default defineConfig({ test: { exclude: [...configDefaults.exclude, ".builds/**"] } });
