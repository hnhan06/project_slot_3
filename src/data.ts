export const features = [
  {
    icon: "▦",
    title: "Khám phá phòng học",
    description: "Xem sức chứa và vị trí để chọn không gian phù hợp với nhóm.",
    rule: "Có minh họa thông tin phòng",
  },
  {
    icon: "◷",
    title: "Xem lịch theo phòng",
    description: "Quan sát lịch trong ngày, lọc theo phòng để lên kế hoạch.",
    rule: "Có giao diện và bộ lọc dữ liệu mẫu",
  },
  {
    icon: "+",
    title: "Đặt phòng theo giờ",
    description:
      "Chọn phòng, thời gian và mục đích cho buổi học hoặc cuộc họp.",
    rule: "Dự kiến · Kiểm tra dữ liệu trước khi lưu",
  },
  {
    icon: "⇄",
    title: "Ngăn lịch chồng chéo",
    description: "Từ chối khi thời gian đặt trùng với lịch đang hoạt động.",
    rule: "Dự kiến · Hai lịch liền kề được phép",
  },
  {
    icon: "◎",
    title: "Quản lý lịch của tôi",
    description: "Xem lại các lịch đã đặt và hủy khi kế hoạch thay đổi.",
    rule: "Dự kiến · Chỉ chủ lịch mới được hủy",
  },
  {
    icon: "◇",
    title: "Lưu lịch đặt phòng",
    description: "Kết nối dữ liệu để lịch vẫn còn khi quay lại ứng dụng.",
    rule: "Dự kiến · API và database thật",
  },
];
export const prompts = [
  {
    title: "Slot 3 · Khảo sát hiện trạng",
    content:
      "Đọc mã nguồn RoomBook. Liệt kê giao diện/tương tác đã có, dữ liệu nào chỉ là mẫu và nghiệp vụ chưa triển khai. Dẫn tên file làm bằng chứng. Chưa sửa code. Không coi giao diện mẫu là chức năng đã hoàn thành.",
  },
  {
    title: "Slot 3 · Làm rõ yêu cầu",
    content:
      "Đọc docs/01-project-brief.md và hiện trạng RoomBook. Hỏi tối đa 5 câu cần làm rõ trước khi viết PRD. Phân biệt sự thật, giả định và quyết định. Sau khi tôi trả lời, đề xuất phạm vi MVP và acceptance criteria kiểm tra được cho luồng đặt phòng. Chưa sửa code.",
  },
  {
    title: "Slot 3 · Phản biện thiết kế",
    content:
      "Rà soát đặc tả nhóm vừa tạo. Nối một tiêu chí nghiệm thu với UI, API, dữ liệu và cách kiểm tra. Tìm điểm mâu thuẫn về trùng giờ, hai lịch liền kề, quyền hủy và hai yêu cầu đồng thời. Chỉ rõ điều đã chốt và điều cần hỏi. Chưa triển khai.",
  },
  {
    title: "Slot 4 · Lập kế hoạch triển khai",
    content:
      "Đọc spec-v1 đã được duyệt của nhóm và mã nguồn RoomBook. Đề xuất kế hoạch thực hiện một luồng UI–API–database. Nêu file thay đổi, công nghệ cần chốt, quyền cần dùng và cách xác minh. Tái sử dụng giao diện. Chờ tôi duyệt trước khi sửa code; không tự deploy hoặc cài tích hợp ngoài.",
  },
  {
    title: "Slot 4 · Kiểm chứng kết quả",
    content:
      "Đối chiếu phần triển khai với AC đã duyệt. Kiểm tra tạo lịch, tải lại, xem lịch đã lưu, hủy lịch của mình, từ chối hủy lịch người khác và từ chối đặt trùng. Kiểm tra dữ liệu không đổi khi thao tác bị từ chối. Báo lệnh đã chạy, kết quả quan sát, bằng chứng và mục chưa kiểm tra. Build thành công chưa chứng minh chức năng đúng.",
  },
];
