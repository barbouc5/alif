package com.alif.compagnie;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(AlifExitPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
