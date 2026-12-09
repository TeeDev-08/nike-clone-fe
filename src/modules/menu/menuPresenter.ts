import * as MenuRepository from './menuRepository';

const MenuPresenter = { ...MenuRepository };

// xử lý dữ liệu gửi lên backend và dữ liệu backend gửi về ở đây
// có thể dispatch action vào redux store nếu cần

export default MenuPresenter;
