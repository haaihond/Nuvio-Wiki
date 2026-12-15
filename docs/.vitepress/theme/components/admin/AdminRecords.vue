<script setup lang="ts">
export type RecordCell = string | {
  value: string
  detail?: string
  monospace?: boolean
  tone?: string
}

defineProps<{
  title: string
  headings: string[]
  rows: RecordCell[][]
  empty: string
}>()
</script>

<template>
  <div class="records">
    <p v-if="!rows.length" class="tool-hint">{{ empty }}</p>
    <table v-else :aria-label="title">
      <thead>
        <tr>
          <th v-for="heading in headings" :key="heading" scope="col">{{ heading }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in rows" :key="index">
          <td v-for="(cell, column) in row" :key="headings[column]">
            <span class="column-label tool-hint" aria-hidden="true">{{ headings[column] }}</span>
            <template v-if="typeof cell === 'string'">{{ cell }}</template>
            <template v-else>
              <component :is="cell.monospace ? 'code' : 'span'" :class="cell.tone">{{ cell.value }}</component>
              <span v-if="cell.detail" class="detail tool-hint">{{ cell.detail }}</span>
            </template>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.records {
  position: relative;
  min-width: 0;
  container: records / inline-size;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
th, td {
  padding: 11px 8px;
  text-align: end;
  line-height: 1.5;
}
th {
  color: var(--color-fd-muted-foreground);
  font-weight: 500;
}
tr { border-bottom: 1px solid var(--color-fd-border); }
tbody tr:last-child { border-bottom: 0; }
th:first-child, td:first-child {
  max-width: 22rem;
  padding-inline-start: 0;
  text-align: start;
}
th:last-child, td:last-child { padding-inline-end: 0; }
td:first-child { font-weight: 500; }
td:not(:first-child) { white-space: nowrap; }
code { font: 13px/1.5 var(--vp-font-family-mono, monospace); }
.detail {
  display: block;
  margin-top: 2px;
  font-weight: 400;
  font-size: 12px;
}
.column-label { display: none; }
.success { color: var(--tool-success); }
.warning { color: var(--tool-warning); }
.danger { color: var(--tool-danger); }

@container records (max-width: 660px) {
  table, tbody { display: block; }
  thead {
    position: absolute;
    inset: 0 auto auto 0;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  tbody tr {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(108px, 100%), 1fr));
    gap: 8px 12px;
    padding-block: 14px;
  }
  tr:first-child { padding-top: 0; }
  tr:last-child { padding-bottom: 0; }
  td {
    min-width: 0;
    padding: 0;
    text-align: start;
  }
  td:first-child {
    grid-column: 1 / -1;
    max-width: none;
  }
  td:not(:first-child) { white-space: normal; }
  .column-label { display: block; font-size: 12px; }
}
</style>
