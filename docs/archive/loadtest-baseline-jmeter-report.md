# Baseline mới nhất

> Trạng thái: **Chưa đủ dữ liệu để chốt baseline**  
> Nguồn: `runs/jm-260830-040156`  
> Thời gian chạy: 30/08/2026 04:01:56 - 04:18:50 (UTC+7)

## 1. Thông tin lần chạy

| Mục | Giá trị |
|---|---|
| Run ID | `jm-260830-040156` |
| Profile | `load-custom-users` |
| Target | `http://172.31.18.14:3000` |
| Công cụ | Apache JMeter |
| Landing users | 2.500 |
| Register users | 1.000 |
| Login users | 1.500 |
| Ticket users | 0 |
| Profile users | 0 |
| Tổng VU cấu hình | 5.000 |
| Ramp-up | 180 giây |
| Duration cấu hình | 600 giây |
| Connect timeout | 10.000 ms |
| Response timeout | 300.000 ms |
| JMeter exit code | 0 |

## 2. Số liệu baseline hiện có

| Chỉ số | Giá trị đo được | Trạng thái / ghi chú |
|---|---:|---|
| Request thật xuống Strapi / phút | Chưa có | Cần log hoặc monitoring từ Strapi |
| VU tối đa trước khi bắt đầu lỗi 5xx/timeout | Chưa xác định | Đã chạy 5.000 VU và có lỗi; chưa có stepped load test để xác định ngưỡng |
| Response time p50 | 1.166 ms | JMeter `Total`, gộp mọi sampler |
| Response time p95 | 293.441,95 ms | JMeter `Total`, gộp mọi sampler |
| Response time p99 | 509.563 ms | JMeter `Total`, gộp mọi sampler |
| Tỷ lệ lỗi | 0,5048% | 1.418 lỗi / 280.905 samples |
| Throughput | 283,41 samples/giây | Không đồng nghĩa với request Strapi/giây |
| CPU / node tại thời điểm gần sập | Chưa có | Cần monitoring hạ tầng |
| RAM / node tại thời điểm gần sập | Chưa có | Cần monitoring hạ tầng |

## 3. Transaction theo trang

| Transaction | Samples | Tỷ lệ lỗi | p50 | p95 | p99 | Throughput |
|---|---:|---:|---:|---:|---:|---:|
| Landing document + assets | 8.113 | 2,2063% | 154.468 ms | 280.383 ms | 497.520,62 ms | 8,16/s |
| Registration document + assets | 7.016 | 4,0621% | 58.862 ms | 174.146,35 ms | 454.079,89 ms | 7,12/s |
| Login document + assets | 10.720 | 3,4328% | 58.311,5 ms | 166.728,55 ms | 427.053,26 ms | 11,07/s |

## 4. Lỗi quan sát được

- Có lỗi `NoHttpResponseException`: target `172.31.18.14:3000` không phản hồi.
- Lỗi xuất hiện ở CSS, image và JavaScript asset.
- JMeter kết thúc với exit code `0`, nhưng điều này chỉ cho biết tiến trình chạy hoàn tất; không có nghĩa tất cả request đều thành công.

## 5. Phạm vi và giới hạn số liệu

- Metric `Total` gộp HTML document, CSS, image, JavaScript, asset-loader và transaction controller.
- p50/p95/p99 tổng hợp không đại diện riêng cho response time của trang hoặc Strapi.
- `5.000 VU` là tổng số thread cấu hình, chưa phải ngưỡng VU tối đa ổn định.
- Chưa có dữ liệu request thực tế xuống Strapi, CPU/RAM từng node và thông tin cấu hình môi trường triển khai.

## 6. Kết luận baseline

Baseline hiện **chưa hoàn tất**. Run mới nhất cho thấy hệ thống đã phát sinh lỗi và latency rất cao tại cấu hình 5.000 VU. Cần bổ sung các dữ liệu sau trước khi dùng baseline để so sánh các layer cache:

1. Request thực xuống Strapi/phút.
2. CPU và RAM theo từng node trong thời gian chạy.
3. Stepped load test để xác định VU tối đa trước khi xuất hiện 5xx/timeout.
4. Thông tin môi trường: commit, số node, worker/node, Redis và Strapi version.
5. Thống nhất phạm vi response time: HTML document, transaction toàn trang hay request Strapi.

## 7. File bằng chứng hiện có

- `runs/jm-260830-040156/run-metadata.json`
- `runs/jm-260830-040156/html/statistics.json`
- `runs/jm-260830-040156/html/index.html`
- `runs/jm-260830-040156/results.jtl`
- `runs/jm-260830-040156/failures.tsv`
