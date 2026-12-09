import * as ViewsRepository from './viewsRepository';

const ViewsPresenter = { ...ViewsRepository };

// ở đây xử lý dữ liệu gửi lên backend và dữ liệu backend gửi về, dữ liệu backend gửi về có thể đc đưa lên store ở đây

export default ViewsPresenter;
