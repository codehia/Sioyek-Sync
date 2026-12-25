{ pkgs, ... }: {
  packages = with pkgs; [
    sqlite
    litecli
  ];
  languages = {
    javascript = {
      enable = true;
      npm = {
        enable = true;
        install.enable = true;
      };
    };
    typescript.enable = true;
  };
}
