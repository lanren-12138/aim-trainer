// 聚合入口：部分 Node 版本（如 v24.18）执行 `node --test tests/` 时不会展开目录，
// 而是把目录当作单个模块解析。提供 tests/index.js 可让该命令正常工作；
// 在会递归发现测试文件的 Node 版本中，此文件不匹配测试文件命名规则，不会被重复执行。
import './storage.test.mjs';
import './stats.test.mjs';
import './smoke.test.mjs';
