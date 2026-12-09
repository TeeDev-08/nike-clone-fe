import * as SettingPageRepository from './settingPageRepository';

const SettingPagePresenter = { ...SettingPageRepository };

// xử lý dữ liệu gửi lên backend và dữ liệu backend gửi về ở đây
// có thể dispatch action vào redux store nếu cần

export default SettingPagePresenter;
