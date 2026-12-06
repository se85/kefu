# QSASA 客服系统 Windows 桌面客户端

这是连接现有 HyperPHP 客服后台的 Electron 桌面壳，不迁移数据库，也不修改服务器上的 PHP/JS。浏览器和手机端仍可照常使用。

## 当前后台地址

默认地址：`https://qsasa.hyperphp.com/admin/dashboard.php`

如果实际后台地址不同，请在 `src/main.js` 中修改 `SUPPORT_URL` 后重新编译。

## 自动生成 Windows 安装程序

GitHub Actions 会在推送到 main 或手动运行时，在 Windows 云端环境编译：

1. 打开仓库的 **Actions**。
2. 选择 **Build Windows Installer**。
3. 等待任务显示绿色成功。
4. 在运行记录底部下载 **QSASA-Windows-Installer** Artifact。
5. 解压 ZIP，运行 `QSASA客服系统-Setup-1.0.0.exe`。

安装程序为 64 位 Windows NSIS 安装包。
