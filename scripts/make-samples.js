import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = (name) => fileURLToPath(new URL(`../samples/${name}`, import.meta.url));

const names = ['Aarav Sharma', 'Aditi Rao', 'Akash Gowda', 'Ananya Hegde', 'Arjun Nair', 'Bhavana Shetty', 'Chetan Kumar',
  'Deepika Iyer', 'Dhruv Patel', 'Divya Reddy', 'Farhan Ali', 'Gayathri Menon', 'Harsha Vardhan', 'Ishaan Gupta',
  'Kavya Murthy', 'Keerthi Prasad', 'Lakshmi Devi', 'Manoj Bhat', 'Meghana Raj', 'Mohammed Zaid', 'Nandini Kulkarni',
  'Nikhil Jain', 'Pallavi Desai', 'Pranav Joshi', 'Priya Singh', 'Rahul Verma', 'Rakshith Acharya', 'Ritika Banerjee',
  'Rohan Das', 'Sahana Urs', 'Sandeep Naik', 'Shreya Ghosh', 'Siddharth Mishra', 'Sneha Pillai', 'Suhas Gowda',
  'Tanvi Kamath', 'Uday Shankar', 'Varsha Hegde', 'Vikram Choudhary', 'Yashaswini M'];
const attended = [44, 46, 31, 48, 40, 35, 42, 47, 38, 29, 45, 49, 36, 41, 50, 33, 43, 39, 37, 27,
  46, 44, 34, 48, 45, 32, 40, 47, 38, 36, 42, 30, 49, 43, 35, 46, 41, 39, 28, 44];
const rows = names.map((name, i) => `01JST24UIS${String(i + 1).padStart(3, '0')},${name},50,${attended[i]}`);
fs.writeFileSync(out('attendance_10_frames.csv'), `usn,name,held,attended\n${rows.join('\n')}\n`);
console.log('Wrote samples/attendance_10_frames.csv');

const video = out('lecture_demo.mp4');
const run = spawnSync('ffmpeg', ['-y', '-loglevel', 'error',
  '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440',
  '-t', '10', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '32', '-c:a', 'aac', '-b:a', '32k',
  '-movflags', '+faststart', video], { stdio: 'inherit' });
if (run.error || run.status !== 0) {
  console.error('ffmpeg is missing or failed: put any small H.264 mp4 (under 300 KB) at samples/lecture_demo.mp4');
  process.exitCode = 1;
} else {
  console.log(`Wrote samples/lecture_demo.mp4 (${fs.statSync(video).size} bytes)`);
}
