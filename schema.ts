import { Type, Schema } from "@google/genai";

// 1. Schema Kiểm tra Giỏ hàng BNPL
export const bnplCartSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    screenType: {
      type: Type.STRING,
      enum: ["cart", "checkout", "term_selection", "order_confirmation", "other"],
      description: "Loại màn hình trong ảnh. Nếu không phải màn hình mua sắm/trả góp, trả về 'other'.",
    },
    provider: {
      type: Type.STRING,
      enum: ["SPAYLATER", "MOMO_TRA_SAU", "TIKTOK_PAYLATER", "HOME_PAYLATER", "KREDIVO", "FUNDIIN", "OTHER"],
      description: "Dịch vụ BNPL đang được chọn",
      nullable: true,
    },
    itemName: {
      type: Type.STRING,
      description: "Tên sản phẩm chính trong đơn hàng",
      nullable: true,
    },
    itemPrice: {
      type: Type.INTEGER,
      description: "Giá mua thẳng / giá đơn hàng gốc trước khi cộng lãi suất hoặc phí chuyển đổi kỳ hạn (VNĐ). Nếu ảnh không hiển thị riêng thì để null.",
      nullable: true,
    },
    totalPayable: {
      type: Type.INTEGER,
      description: "Giá trị gốc / tổng thanh toán của đơn hàng (VNĐ)",
      nullable: true,
    },
    selectedTerm: {
      type: Type.INTEGER,
      description: "Số kỳ trả góp đang được tick chọn (1, 2, 3, 6, 12). Không suy đoán nếu chưa chọn.",
      nullable: true,
    },
    amountPerTerm: {
      type: Type.INTEGER,
      description: "Số tiền phải trả mỗi kỳ đúng như hiển thị (VNĐ). Không tự chia.",
      nullable: true,
    },
    dueDayOfMonth: {
      type: Type.INTEGER,
      description: "Ngày đến hạn hàng tháng (1-31). CHỈ điền nếu ảnh ghi rõ, nếu không thì null.",
      nullable: true,
    },
    isZeroInterest: {
      type: Type.BOOLEAN,
      description: "Ảnh có ghi rõ ưu đãi 0% lãi suất / miễn phí chuyển đổi hay không",
      nullable: true,
    },
  },
  required: ["screenType"],
};

// 2. Schema Ghi nhận Chi tiêu
export const expenseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    isDeduction: {
      type: Type.BOOLEAN,
      description:
        "true nếu ảnh thể hiện tiền bị trừ khỏi tài khoản/ví/thẻ. false nếu là tiền vào, hoàn tiền, hoặc đơn BNPL chưa bị trừ tiền",
    },
    amount: {
      type: Type.INTEGER,
      description: "Số tiền bị trừ bằng VNĐ, số nguyên dương, bỏ dấu chấm/phẩy ngăn cách. null nếu không rõ",
      nullable: true,
    },
    category: {
      type: Type.STRING,
      enum: [
        "Ăn uống",
        "Cà phê",
        "Mua sắm",
        "Di chuyển / Xăng xe",
        "Nhà ở / Điện nước",
        "Internet / Điện thoại",
        "Giải trí",
        "Y tế",
        "Giáo dục",
        "Chuyển tiền",
        "Trả nợ / Trả góp",
        "Khác",
      ],
      description: "Chọn đúng 1 danh mục phù hợp nhất. null nếu không phải giao dịch chi tiêu",
      nullable: true,
    },
    paymentMethod: {
      type: Type.STRING,
      enum: ["MOMO", "ZALOPAY", "BANK", "CARD", "CASH", "SPAYLATER", "MOMO_TRA_SAU", "OTHER"],
      description: "Nguồn tiền bị trừ, theo đúng ảnh hiển thị",
      nullable: true,
    },
    transactionDate: {
      type: Type.STRING,
      description:
        "Ngày giao dịch dạng YYYY-MM-DD. Thiếu năm thì dùng năm hiện tại được cung cấp trong prompt. Không có ngày thì null, không suy đoán",
      nullable: true,
    },
    transactionTime: {
      type: Type.STRING,
      description: "Giờ giao dịch dạng HH:mm (24 giờ) nếu có trong ảnh",
      nullable: true,
    },
    transactionId: {
      type: Type.STRING,
      description: "Mã giao dịch / mã tham chiếu nếu có, dùng để lọc trùng",
      nullable: true,
    },
  },
  required: ["isDeduction"],
};

// 3. Schema Ghi nhận Thu nhập
export const incomeSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    isIncome: {
      type: Type.BOOLEAN,
      description:
        "true nếu ảnh thể hiện tiền được cộng vào tài khoản/ví. false nếu là tiền bị trừ hoặc giao dịch khác",
    },
    amount: {
      type: Type.INTEGER,
      description: "Số tiền nhận được bằng VNĐ, số nguyên dương, bỏ dấu chấm/phẩy ngăn cách. null nếu không rõ",
      nullable: true,
    },
    sender: {
      type: Type.STRING,
      description: "Tên người gửi hoặc đơn vị chuyển tiền. null nếu ảnh không ghi rõ",
      nullable: true,
    },
    incomeCategory: {
      type: Type.STRING,
      enum: [
        "Lương / Làm thêm",
        "Gia đình trợ cấp",
        "Học bổng / Thưởng",
        "Thu nợ / Hoàn tiền",
        "Khác",
      ],
      description: "Phân loại nguồn thu phù hợp nhất dựa trên người gửi/nội dung. null nếu không phải giao dịch thu nhập",
      nullable: true,
    },
    transactionDate: {
      type: Type.STRING,
      description:
        "Ngày nhận tiền dạng YYYY-MM-DD. Thiếu năm thì dùng năm hiện tại được cung cấp trong prompt. Không có ngày thì null, không suy đoán",
      nullable: true,
    },
    transactionTime: {
      type: Type.STRING,
      description: "Giờ nhận tiền dạng HH:mm (24 giờ) nếu có trong ảnh",
      nullable: true,
    },
    transactionId: {
      type: Type.STRING,
      description: "Mã giao dịch / mã tham chiếu nếu có, dùng để lọc trùng",
      nullable: true,
    },
  },
  required: ["isIncome"],
};
