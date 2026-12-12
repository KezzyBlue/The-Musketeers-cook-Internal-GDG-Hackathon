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
      description: "Tên ngắn gọn của sản phẩm, tối đa 40 ký tự, bỏ size/màu/mô tả quảng cáo/hashtag/tên shop",
      nullable: true,
    },
    itemPrice: {
      type: Type.INTEGER,
      description: "Giá mua thẳng / giá đơn hàng gốc trước khi cộng lãi suất hoặc phí chuyển đổi kỳ hạn (VNĐ). Nếu ảnh không hiển thị riêng thì để null.",
      nullable: true,
    },
    totalPayable: {
      type: Type.INTEGER,
      description:
        "Tổng số tiền phải trả cho cả gói trả góp (VNĐ) = amountPerTerm × selectedTerm, đã gồm phí/lãi. KHÔNG phải giá gốc sản phẩm (giá gốc là itemPrice). Ảnh không ghi tổng thì null.",
      nullable: true,
    },
    selectedTerm: {
      type: Type.INTEGER,
      description: "Số kỳ trả góp đang được tick chọn (1, 2, 3, 6, 12). Không suy đoán nếu chưa chọn.",
      nullable: true,
    },
    amountPerTerm: {
      type: Type.INTEGER,
      description:
        "Số tiền mỗi kỳ đúng như màn hình hiển thị (VNĐ). Không tự chia, không cộng thêm phí (SPayLater hiển thị số mỗi kỳ đã gồm phí, vd \"72.542đ × 2 kỳ, Gồm 4.042đ phí / kỳ\" thì amountPerTerm = 72542).",
      nullable: true,
    },
    feePerTerm: {
      type: Type.INTEGER,
      description:
        "Phụ phí / lãi mỗi kỳ (VNĐ) nếu ảnh ghi rõ, vd \"Gồm 4.042đ phí / kỳ\" thì 4042. Đây là phần đã nằm trong amountPerTerm, không phải tiền cộng thêm. null nếu 0% lãi / miễn phí hoặc ảnh không ghi.",
      nullable: true,
    },
    termOptions: {
      type: Type.ARRAY,
      description:
        "TẤT CẢ các gói kỳ hạn hiển thị trên ảnh, kể cả gói không được chọn, mỗi gói một phần tử với số đúng như màn hình. Vd bảng SPayLater \"137.000đ x 1 kỳ, 72.542đ x 2 kỳ, 49.709đ x 3 kỳ\" thì [{term:1,amountPerTerm:137000},{term:2,amountPerTerm:72542},{term:3,amountPerTerm:49709}]. Ảnh không có bảng kỳ hạn thì null.",
      nullable: true,
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.INTEGER, description: "Số kỳ của gói, vd 6 trong \"x 6 kỳ\"" },
          amountPerTerm: { type: Type.INTEGER, description: "Tiền mỗi kỳ của gói này như màn hình (VNĐ, đã gồm phí)" },
        },
        required: ["term", "amountPerTerm"],
      },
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
    merchant: {
      type: Type.STRING,
      description: "Tên cửa hàng / đơn vị nhận tiền nếu có trong ảnh",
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
