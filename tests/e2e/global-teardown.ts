import { seedTool } from '../helpers/env';
import { BASELINE } from './shared';

export default function teardown() {
  console.log(seedTool('restore', BASELINE).trim());
  console.log(seedTool('test-date', 'clear').trim());
}
